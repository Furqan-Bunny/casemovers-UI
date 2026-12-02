# Data export (CSV, Excel, PDF)

Portal users can export the rows of a board table they are looking at to a CSV, Excel
(`.xlsx`) or PDF file. The export honours the same dashboard configuration that decides
what each user can see, and it is generated on the server so that nothing the browser
cannot see can end up in a file.

## How permissions work

Export settings live on each board of a dashboard configuration (`BoardConfig.exportConfig`
in `lib/types/dashboard.ts`), alongside `visibleColumns`, `editableColumns` and
`fileColumns`:

```ts
exportConfig?: {
  enabled: boolean;          // off by default — no Export button, API refuses
  formats: ('csv' | 'xlsx' | 'pdf')[];
  excludedColumns: string[]; // visible columns that may NOT be exported
  maxRows?: number;          // optional admin cap (server hard cap: 5,000 rows)
}
```

The rule is deliberately a deny-list:

* **Export off** (the default, and for every configuration that predates the feature):
  no Export button, and the API answers 403.
* **Export on**: every column the user can see is exportable, except the ones the admin
  turned off in "Fields users can export". A newly added visible column is therefore
  exportable until an admin says otherwise, which matches how the rest of the field
  visibility model behaves.
* **Hidden columns are never exportable.** The server computes
  `exportable = visibleColumns − excludedColumns` from the user's *effective* board config
  and rejects a request that names any other column.
* **Rows** are checked one by one with the same row-level filter the table uses
  (`verifyPatientAccess`). On a board with a `cascadeFilterConfig` the cascade is a
  boundary, as on the table: a row must link to a parent row the user may see, plus the
  board's own column-value / conditions filter (`lib/export/export-access.ts`). The admin
  display filter is applied too. Rows the user may not see are dropped and counted in the
  `X-Export-Skipped` response header; the file never contains them.
* **Linked clients.** A board in a custom config that names another client is exported
  with that client's Monday key only when the user is linked to that client on the server
  side (session clients or the company's clients). Otherwise the export answers 404.

Custom (per-user, per-company, template) configs override role-based configs per board;
when a custom board has no export setting of its own it inherits the role board's
(`lib/resolve-board-config.ts`, `lib/resolve-user-dashboards.ts`). Sync groups and
templates copy `boards[]` wholesale, so the setting propagates with them.

## Where things are

| Piece | Location |
|---|---|
| Admin settings section | `components/admin/export-settings-section.tsx`, used by the dashboard form modal and both user-settings pages (admin and medical) |
| End-user dialog and toolbar button | `components/dashboard/export-dialog.tsx`, rendered on the six board pages |
| API | `POST /api/stakeholder/boards/[boardSlug]/export` |
| Shared board-config resolution (stream route and export) | `lib/resolve-board-config.ts` |
| Pure rules and writers (unit-tested) | `lib/export/` — `export-policy.ts`, `cell-text.ts`, `csv.ts`, `xlsx.ts`, `pdf.ts`, `filename.ts` |
| Tests | `npm run test:export` (`tests/export-policy.test.ts`, `tests/export-writers.test.ts`) |

## Row selection and filters

Each board table has a checkbox column (`components/board/row-selection.tsx`, state in
`hooks/use-row-selection.ts`, pure rules in `lib/row-selection.ts`). The header checkbox selects
the current page; the stats strip then offers "Select all N in view" and "Clear selection".

Selection and filters compose the same way for both ways of taking data out of a board:

* **Export** sends the selected rows when there is a selection (the dialog defaults to
  "Selected rows" and still offers "All rows in view"), otherwise every row in the filtered and
  sorted view, never just the visible page.
* **Download files** zips the files on the selected rows when there is a selection, otherwise the
  files on every row the filters leave visible. The button label says which.
* A selected row that a filter later hides is **not** exported or downloaded: the pages only ever
  see `selection ∩ view`, and every write to the selection re-restricts it to the view. The
  server re-checks every id it receives regardless (see below).
## Request flow

1. The browser sends `{ format, itemIds, columnIds, clientId? }` with the CSRF header.
   `itemIds` are the rows in the user's current view (filtered and sorted, not just the
   page) or the selected rows; `columnIds` are the fields they ticked.
2. The server authenticates with the shared session helpers, refuses preview /
   impersonation sessions, and rate-limits per user.
3. The tenant is the session's client; a different `clientId` is accepted only if it is on
   the server-derived list for that user (company admins, attorneys, company-linked
   external users).
4. The user's effective board config is resolved exactly as the board stream does.
5. The export policy is derived; the format and every requested column are validated;
   the row count is checked against the cap.
6. Items are fetched from Monday.com by id (GraphQL variables, 100 per call), items that
   belong to another board are dropped, each remaining row passes `verifyPatientAccess`
   (or the cascade check on a cascade board), the display filter is applied, file-column
   gates are applied, and file mirrors are resolved.
7. Cells are rendered to text with the same rules as the table (checkbox → Yes/No,
   relations → names, files → file names, admin display formats), then written as CSV
   (UTF-8 BOM, formula-neutralized), `.xlsx` (built with jszip, inline strings so no cell
   can become a formula) or PDF (pdf-lib, header row repeated, confidentiality footer).
8. Before the file is sent, the export is written to `auditLogs` (`PHI_EXPORT`: counts,
   column ids and the exported item ids, never cell values) and `phiAccessLogs`
   (`export_data`). If the audit write fails, no file is sent.
9. The response is an attachment with `Cache-Control: no-store`.

## What this replaced

`lib/export-utils.ts` (a browser-side CSV builder with hard-coded column ids) and
`app/api/audit/export-log/route.ts` (an audit entry the browser reported about itself)
were removed. Neither was wired to a button, and both bypassed field-level permissions.

## Known limitations (first release)

* The export runs against one client at a time. On merged multi-client views (`mergeAll`),
  rows that belong to another client are not returned by that client's Monday key and are
  counted as withheld.
* Admin-only pages (`/dashboard/admin/patients`, `/dashboard/admin/boards/…`) keep their
  earlier placeholder Export buttons; admins have no dashboard configuration to derive a
  policy from, so they are out of scope here.
* On boards whose row filter (or cascade parent's filter) is `match_item_via_relation`, the
  user's matches are looked up once per export (`_relationMemo` in
  `lib/row-level-access.ts`), and cascade parents are read and checked once for all rows
  (`cascadeAllowedItemIds`). Each row is then decided locally. The route still runs with a
  120 s budget and fails closed rather than fast.
* Subitem columns are never exported.
