# CaseMovers Postgres database (Firebase mirror)

These are Postgres tables for every Firestore collection the portal uses. They are filled with **dummy data**, so the schema can be checked before any real data moves. Nothing here reads from Firebase.

## What's here

| Path | What it does |
|---|---|
| `migrations/0001_core.sql` | Practices (`clients`), legacy practice collections, intake tokens and case submissions |
| `migrations/0002_companies_reports_system.sql` | External companies, custom reports and their runs, saved filters, notifications, sync state, audit monitor, Monday activity reports, webhook logs |
| `migrations/0003_users_auth.sql` | Admins, internal and external users, attorneys, legacy users, the five session collections, trusted devices, MFA codes, password reset tokens, rate limits |
| `migrations/0004_logs.sql` | Every log collection, including PHI access and export audits |
| `migrations/0005_config_cache.sql` | Extension configs and their versions, intake form configs, dashboard templates, system cache, synced Monday board copies |
| `scripts/seed.ts` | Dummy data: 5 practices, 6 companies, users, sessions, logs. Ids between tables stay consistent |
| `scripts/check.ts` | Checks that every reference points at a row that exists |

There are **54 tables**.

## How each table maps to Firestore

- **`id`** is the Firestore document id. Subcollections (`customReports/{id}/runs`, `extensionConfigs/{id}/versions`) use a two-part key `(parent id, id)`.
- **Columns** use the snake_case form of the Firestore field name, so `clientId` becomes `client_id`.
- **Nested maps** and arrays of maps are stored as `jsonb`.
- **Firestore Timestamps** become `timestamptz`.
- **`extra jsonb`** catches any field that has no column of its own. The importer must put every unknown field there so that no data is lost.
- **There are no foreign-key constraints.** Firestore data contains dangling ids, so relationships are indexed and documented instead. Run `npm run db:check` to find orphans.
- **The `synced_board_<boardId>` collections** all go into one table, `synced_board_items`, keyed by `(board_id, id)`.
- **Password hashes** are copied unchanged: scrypt for `admins`, bcrypt (or legacy SHA-256) for portal users.

## Commands

```
npm run db:migrate          # create the tables (applies only migrations that haven't run yet)
npm run db:seed             # empty every table and refill it with dummy data
npm run db:check            # check that ids between tables line up
```

If `DATABASE_URL` is not set, the commands use PGlite, an in-process Postgres stored in `db/.local/` (git-ignored). If it is set, they run against that Postgres, such as the AWS dev database, over TLS.

`npm run db:migrate -- --reset` drops every table first. Against `DATABASE_URL` it also requires `ALLOW_RESET=yes`. **Never run it on a database that holds real data.**

## Dummy logins

Every account in the seed (admins, practices, users, attorneys) uses the password `CaseMovers-Demo-2026!`. The emails are on `.example` domains. None of them are real people.

## Later: importing Firebase

Write one importer that reads each collection with firebase-admin and maps each document as follows:

- doc id → `id`
- each known field → its column
- everything else → `extra`

Then insert in batches. The tables and indexes already exist, so the import only adds rows.

## AWS dev database

The dev database is an Aurora PostgreSQL 17 (Serverless v2) cluster in its own VPC and security group, separate from every other workload in the account. Account ids, endpoints and secret names are kept out of the repo; ask the project admin.

| What | Setup |
|---|---|
| Engine | Aurora PostgreSQL 17, Serverless v2, scales to zero when idle |
| Password | AWS-managed in Secrets Manager. It is never stored in the repo |
| Network | dedicated VPC and security group; port 5432 open only to allow-listed IPs |
| Data API | on, so the RDS Query editor works in the browser |
| Files | private S3 bucket (encrypted, public access blocked, HTTPS only), set with `PREVIEW_S3_BUCKET` |
| Cost | everything tagged `Project=CaseMovers`, `Environment=dev`, with a monthly budget on that tag |
| Safety | deletion protection on, storage encrypted, daily backups |

**To run the scripts against AWS:** fetch the secret into `DATABASE_URL` without printing it, set `DATABASE_SSL=no-verify` (the RDS CA is not in Node's trust store), set `PREVIEW_S3_BUCKET` to upload seed files, then run `npm run db:migrate`, `db:seed` or `db:check`. Your IP must be in the security group.

**Before any real data goes in:**
- remove the public access and the IP rule
- confirm that the AWS BAA covers this account
- switch TLS to verify against the RDS CA bundle
