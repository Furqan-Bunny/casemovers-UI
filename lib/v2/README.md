# New UI on the AWS test database (live mode)

The new UI (`app/ui-preview`) runs in one of two modes:

- **mock mode** (default, and the public Vercel demo): pages use the sample data in `app/ui-preview/_mock/*`.
- **live mode** (`PREVIEW_DATA=postgres` + `PREVIEW_DATABASE_URL`): pages read and write the AWS Postgres tables created by `db/migrations/*`. Field-by-field notes are in `db/README.md` and in the migration comments.

Mock mode must keep working exactly as before. Every live change is gated, so nothing breaks when `live` is absent.

## The pattern

Reference implementation: Manage admins.

| Layer | Reference file |
|---|---|
| server page | `app/ui-preview/[role]/manage-admins/page.tsx` |
| repo | `lib/v2/repo/admins.ts` |
| API | `app/api/preview-data/admins/route.ts` and `app/api/preview-data/admins/[id]/route.ts` |
| client | `app/ui-preview/_components/admin/manage-admins.tsx` |

1. **Server page loads the data.** `page.tsx` becomes `async` with `export const dynamic = 'force-dynamic'`.
   - When `liveData()` is false, render exactly what it rendered before.
   - When it is true:
     - call `await pageViewer([...roles])` from `lib/v2/guard`;
     - load data through a repo function in `lib/v2/repo/<area>.ts`, **scoped to the viewer** (see Access rules);
     - pass it to the client component as a `live` prop.
2. **Repo functions return the UI's own types.** These are the interfaces in `_mock/*.ts`, so components barely change. Convert timestamps with `iso()`.
   - Data the UI needs but the schema has no column for comes from:
     - the row's `extra` jsonb (read: `row.extra?.foo`; write: `extra = extra || $json`);
     - or a derived value, such as counts via subqueries.
   - **Never add migrations.**
3. **The client component takes an optional `live` prop.**
   - `useState(live?.x ?? MOCK_X)` plus `React.useEffect(() => { if (live) setX(live.x) }, [live])`.
   - Mock behaviour stays in the `else` branch.
4. **Writes go through API routes** under `app/api/preview-data/<area>/...`.
   - Each handler is wrapped in `route(roles, fn)` from `lib/v2/guard`, which already handles: live-only, same-origin, the session, role checks, JSON errors, and a 500 on throw.
   - Throw `bad()`, `forbidden()` or `missing()` for user-facing errors.
   - Validate every field server-side. Never trust ids from the client: re-check that the row belongs to the viewer's scope.
   - On the client, use `useLiveAction()` from `app/ui-preview/_components/live-api.ts`: `await run(path, method, body, successMessage)`. It toasts errors, calls `router.refresh()` so the server page reloads, and returns null on failure.
   - For reads after page load (search-as-you-type, lazy panels), use `liveFetch(path)` with a GET route.
5. **Audit trail.** Every write calls `audit(viewer, action, description, metadata, meta)`, which goes to the same log tables the portal uses.
6. **Toasts.** Drop the "(preview)" suffix in live branches.

## Access rules

These are enforced in repo and API code, not only in the UI.

| Role | Data they can reach |
|---|---|
| `admin` | everything. Primary admin = `admins.role = 'super_admin'` |
| `medical` (`viewer.kind = 'practice'`) | rows where `client_id = viewer.clientId` (the `clients.id`) |
| `internal` | their practice (`viewer.clientId`), and only what their dashboard config allows |
| `provider`, `non-provider`, `company-admin` (external users) | their `company_id` (EXTCO business id, `viewer.companyId`) and their practice(s) |
| `attorney` | their `clients` list and law firm |

`clientScope(viewer)` in `guard.ts` returns `null` (all) or the list of allowed `client_id`s.

## Rules

- **Don't change these files:** `lib/v2/db.ts`, `lib/v2/auth.ts`, `lib/v2/guard.ts`, `live-api.ts`, `preview-shell.tsx`, and `_mock/*.ts` (types may be imported from them). If a shared helper is missing, add it in your own repo file.
- **SQL:** parameterized queries only (`$1`…). Table and column names must never come from input.
- **Passwords:** bcrypt (`bcryptjs`, cost 12) for portal users; scrypt (see `repo/admins.ts`) for admins. Never return hashes, tokens or `monday_config.apiKey` to the client.
- **Testing:**
  - Dev server: `http://localhost:3012`. It is already running in live mode. Do not restart it.
  - Logins: seeded accounts, password `CaseMovers-Demo-2026!`. For example:
    - `morgan@casemovers.example` (primary admin)
    - `admin@northside-spine.example` (practice)
  - Look up more emails with a read query.
  - Use curl with `-H "Origin: http://localhost:3012"` for writes.
- **Type-check:** `npx tsc --noEmit -p .` must stay at the current error baseline (172 pre-existing errors). Don't add new ones.

## Added in the second pass (no sample data anywhere in live mode)

**Migration `0006`** adds:

| Table / column | What it holds |
|---|---|
| `boards` | Monday boards |
| `board_columns` | `(board_id, column_id)` → `title`, `type`, `position`, `settings`; status labels live in `settings.labels` (label → colour) |
| `item_updates` | comments on an item, with replies (`parent_id`). `body` is sanitized HTML; `mentions` is a `text[]` of names |
| `item_files` | file metadata; the bytes are in S3 (`s3_bucket` / `s3_key`). The file column JSON in `synced_board_items.custom_fields` holds `{ name, fileId }` pointing at `item_files.id` |
| `system_settings` | key/value. Example: `admin_security_policy` |
| `locked_at` / `locked_by` / `lock_reason` | on every account table. Sign-in refuses locked accounts |
| `avatar_key` | on every account table, the S3 key of the profile photo |

**Files: `lib/v2/s3.ts`.**
- Use `presignUpload` (PUT, 5 minutes) for uploads: the browser uploads straight to S3, then calls an API to confirm, which re-checks the object with `headObject`.
- Use `presignDownload` (GET, 5 minutes) for downloads, and `deleteObject` to remove a file.
- Max upload size is 25 MB. Keys look like `clients/<clientId>/items/<itemId>/<fileId>/<cleanFileName>` or `avatars/<kind>/<id>/<rand>`.
- Never expose a bucket URL without a signature.

**Read-only sessions.**
- `Viewer.readOnly` is true for admin "live preview" sessions: the target user's `*_sessions` row has `is_impersonation = true`, `read_only = true` and `impersonated_by = <admin email>`.
- `route()` already rejects every non-GET request from a read-only viewer.

**Live mode must not show sample data.** In a live branch, never render values from `_mock/*`. Static option lists such as EMR options and the permission catalogue are fine.
