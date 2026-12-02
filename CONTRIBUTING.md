# Contributing to CaseMovers

CaseMovers holds patient data (PHI) for several medical practices. Every change is reviewed for
security before it reaches `main`. These rules apply to everyone, including the project owner.

## Ground rules

- **Never test against production or with real patient data.** Use a local environment with test
  data: the Firebase emulator, test accounts, a test Monday.com board.
- **No secrets in git.** Secrets live only in Vercel environment variables. Never commit, paste or
  log a key, token or password, and never commit an `.env*` file. If a secret reaches git, tell the
  project owner at once so it can be rotated. Deleting the commit is not enough.
- **No patient data anywhere outside the app:** not in code, tests, fixtures, screenshots, pull
  requests, issues, chat or logs.
- **Keep the repository private.** Security items must never be copied to anywhere outside the team.

## How a change reaches `main`

1. **Branch from an up-to-date `main`,** one change per branch:
   `feature/<name>`, `fix/<name>`, `docs/<name>`, or `security/F-nn-<name>` for a worklist item.
2. **Never push to `main` directly.** Every change goes through a pull request. GitHub does not
   enforce this on the current plan, so it is a team rule.
3. **Before you open the pull request (and again before each later push to it):**
   - read your complete diff: `git diff origin/main...HEAD`;
   - run the unit tests: `node --experimental-strip-types --no-warnings --test tests/*.test.ts`;
   - run the type check: `npx tsc --noEmit`. The project still has older errors, so make sure none
     are new in the files you changed. The production build ignores type errors, so this is the
     only place they are caught;
   - type-check the tests: `npm run typecheck:tests` (`tsc -p tsconfig.tests.json`). The main
     type check skips `tests/`, and the test runner only strips types, so this must pass with no
     errors;
   - lint the files you changed: `npx next lint --file <path> [--file <path> …]`;
   - add or update tests for the behaviour you changed, especially anything about sign-in,
     sessions, permissions or tenants.
4. **Open the pull request and fill in its checklist** (it appears automatically). Tick each item
   or mark it `N/A` with a reason, and say how you tested.
5. **A second developer reviews** against the checklist and the security rules, runs the tests, and
   approves. Do not merge your own pull request without that approval.
6. **After the merge,** delete the branch. For a worklist item, update its row on the status board
   (below).

Never use `--no-verify`, force-push `main`, or rewrite history that others have pulled.

## Security rules

Every change must keep the 14 rules in
[Rules every fix must keep](https://github.com/motoxkid/CaseMover/blob/security/worklist/docs/security/SECURITY-WORKLIST.md#rules-every-fix-must-keep).
In short:

- authenticate in every handler with the shared helpers in `lib/session-auth.ts`;
- take the tenant from the session, never from the request;
- authorize the object actually used, and fail closed;
- no request values pasted into Monday.com queries (use GraphQL variables);
- return only the fields needed: never hashes, temporary passwords, session ids or whole documents;
- audit-log patient data access, and keep patient data out of logs, URLs and browser storage;
- no session before MFA, and disabling a user ends their sessions and tokens.

## Security worklist

Known security issues are tracked in `docs/security/SECURITY-WORKLIST.md` on the
**`security/worklist`** branch. That copy is the live one. The copy on `main` is a snapshot from
2026-11-11 and is not updated.

- Claim an item by putting your name and `In progress` on its status-board row, on the
  `security/worklist` branch. Fix it on `security/F-nn-<name>` from `main`, in a pull request titled
  `[F-nn] <summary>` that shows how each *Done when* condition was checked.
- Found something new? Add it under the next free number, with the same fields and a board row.
- Never merge `main` into `security/worklist`.

## Changes outside git

Some changes live outside the code: Vercel environment variables, Firebase console settings,
Firestore rules deploys, Monday.com, Twilio, Brevo. Name them in the pull request (names only, never
values) and tell the project owner, who records them.
