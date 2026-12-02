## What and why

<!-- 1–3 sentences: what changed and why. Link the request or worklist item (F-nn). -->

## How it was tested

<!-- Tests added or run, and what you checked by hand (test accounts / emulator only — never production). -->

- [ ] Unit tests pass: `node --experimental-strip-types --no-warnings --test tests/*.test.ts`
- [ ] No new type errors in changed files: `npx tsc --noEmit`
- [ ] No new lint errors in changed files: `npx next lint --file <path>`

## Security checklist

Tick each item, or write `N/A` and why. See [CONTRIBUTING.md](../CONTRIBUTING.md) and the
[14 security rules](https://github.com/motoxkid/CaseMover/blob/security/worklist/docs/security/SECURITY-WORKLIST.md#rules-every-fix-must-keep).

**Every change**
- [ ] I read the complete diff, not only the commit messages.
- [ ] No secrets, credentials, tokens or patient data were added (code, comments, tests, fixtures, screenshots).
- [ ] Nothing new is logged that could contain patient data, passwords, MFA codes, session ids, tokens or whole request bodies.
- [ ] Error responses stay generic: no stack traces or raw upstream errors, and no hint whether an account exists.
- [ ] Changes outside git that this depends on (Vercel, Firebase console, Firestore rules deploy, Monday.com, Twilio, Brevo) are listed below by name.

**API routes** (if any changed)
- [ ] Every new or changed handler checks the session or token itself, with the shared helpers in `lib/session-auth.ts`, before doing any work.
- [ ] The tenant (clientId / companyId) comes from the session, never from the body, query, headers or a script-readable cookie.
- [ ] Every id from the request is checked against what this caller may access before it is read, changed or deleted.
- [ ] Role checks are enforced in the handler, not only hidden in the UI.
- [ ] Access checks fail closed (missing config, unknown type or upstream error = deny).
- [ ] Request bodies are validated field by field; no whole body is written to Firestore.
- [ ] Monday.com queries use GraphQL variables; nothing from the request is pasted into a query.
- [ ] Patient-data reads, changes, downloads and exports are audit-logged.
- [ ] Endpoints that check passwords or tokens, or send email/SMS, are rate limited.
- [ ] Responses never include password hashes, temporary passwords, MFA codes, session ids, keys or whole user documents.
- [ ] A read-only preview session cannot write.

**Sign-in, sessions, MFA, passwords** (if touched)
- [ ] Ids, tokens, codes and temporary passwords come from `crypto` randomness.
- [ ] Session cookies stay httpOnly + secure + sameSite=strict; session checks enforce active, not expired and the 15-minute idle timeout.
- [ ] MFA cannot be skipped: no session before the code is verified.
- [ ] Password changes check the current password or a single-use token, enforce the policy on the server, and end other sessions.
- [ ] Forced password change and disabled accounts are enforced by the API, not only by a page redirect.

**Browser code** (if touched)
- [ ] No user- or patient-supplied text is rendered as HTML without sanitizing.
- [ ] Nothing sensitive is kept in localStorage, sessionStorage or script-readable cookies.
- [ ] No patient data in URLs, page titles or console output.
- [ ] Every UI permission check is backed by a server-side check.
- [ ] No new background polling that keeps a session alive.

**Dependencies, email** (if touched)
- [ ] New packages are necessary and intended; no new high/critical `npm audit` advisories; only one lockfile changed.
- [ ] Emails/SMS carry the minimum information and no patient data; user text is HTML-escaped in templates.

## Changes outside git

<!-- Names only, never values. Write "none" if there are none. -->

## Reviewer

- [ ] A second developer reviewed this against the checklist and the security rules, ran the tests, and approves.
