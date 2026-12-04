-- Log collections. One table per Firestore collection so the import stays 1:1.
-- Logs are append-only in the app: no retention rule exists in Firestore today.
-- ip_address keeps the raw value (it can be a comma list from x-forwarded-for).

-- ---- Admin-style logs (UPPER_CASE actions, status, details) --------------------------------

CREATE TABLE admin_activity_logs (
  id                 text PRIMARY KEY,
  admin_email        text,
  email              text,              -- non-admin actor (extension logins)
  user_id            text,
  action             text NOT NULL,
  status             text,              -- SUCCESS | FAILED | ERROR
  ip_address         text,
  user_agent         text,
  session_id         text,
  error              text,
  details            jsonb,
  target_email       text,
  target_user_id     text,
  target_user_type   text,
  target_client_id   text,
  target_client_name text,
  company_id         text,
  source_user_id     text,
  source_user_type   text,
  mode               text,              -- independent | linked
  total_users        integer,
  success_count      integer,
  skipped_count      integer,
  failed_count       integer,
  targets            jsonb,             -- [{userId, userType, status?}]
  "timestamp"        timestamptz NOT NULL,
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX admin_activity_logs_ts_idx     ON admin_activity_logs ("timestamp" DESC);
CREATE INDEX admin_activity_logs_actor_idx  ON admin_activity_logs (admin_email, "timestamp" DESC);
CREATE INDEX admin_activity_logs_action_idx ON admin_activity_logs (action);

CREATE TABLE activity_logs (           -- practice-side MFA logs (no reader today)
  id                   text PRIMARY KEY,
  client_id            text,
  performed_by         text,
  performed_by_user_id text,
  action               text NOT NULL,
  status               text,
  ip_address           text,
  user_agent           text,
  target_user_id       text,
  target_user_type     text,
  total_users          integer,
  success_count        integer,
  failed_count         integer,
  skipped_count        integer,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX activity_logs_client_idx ON activity_logs (client_id, "timestamp" DESC);

-- ---- Entity logs (lower_snake actions, description, performedBy, metadata) -----------------
-- Shared columns are identical across these tables; each adds its entity key.

CREATE TABLE internal_user_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  internal_user_id     text,
  action               text NOT NULL,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  user_id              text,
  client_id            text,
  status               text,
  ip_address           text,
  user_agent           text,
  metadata             jsonb,
  details              jsonb,
  migrated_from        text,             -- 'externalUserLogs' for rows moved by move-to-internal
  original_log_id      text,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX internal_user_logs_entity_idx ON internal_user_logs (internal_user_id, "timestamp" DESC);
CREATE INDEX internal_user_logs_client_idx ON internal_user_logs (client_id, "timestamp" DESC);
CREATE INDEX internal_user_logs_ts_idx     ON internal_user_logs ("timestamp" DESC);

CREATE TABLE external_user_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  external_user_id     text,
  action               text NOT NULL,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  user_id              text,
  client_id            text,
  company_id           text,
  status               text,
  ip_address           text,
  user_agent           text,
  user_email           text,
  user_role            text,
  external_role        text,
  resource_type        text,
  resource_id          text,
  metadata             jsonb,
  details              jsonb,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX external_user_logs_client_idx ON external_user_logs (client_id, external_user_id, "timestamp" DESC);
CREATE INDEX external_user_logs_entity_idx ON external_user_logs (external_user_id, "timestamp" DESC);
CREATE INDEX external_user_logs_ts_idx     ON external_user_logs ("timestamp" DESC);

CREATE TABLE attorney_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  attorney_id          text,
  action               text NOT NULL,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  user_id              text,
  client_id            text,
  email                text,             -- the attorney's email on some actions
  status               text,
  ip_address           text,
  user_agent           text,
  metadata             jsonb,
  details              jsonb,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX attorney_logs_entity_idx ON attorney_logs (attorney_id, "timestamp" DESC);
CREATE INDEX attorney_logs_client_idx ON attorney_logs (client_id, "timestamp" DESC);
CREATE INDEX attorney_logs_ts_idx     ON attorney_logs ("timestamp" DESC);

CREATE TABLE medical_practice_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  client_id            text,             -- entity key: the practice
  action               text NOT NULL,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  user_id              text,
  status               text,
  ip_address           text,
  user_agent           text,
  metadata             jsonb,            -- ipAddress/userAgent live in here for this collection
  details              jsonb,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX medical_practice_logs_client_idx ON medical_practice_logs (client_id, "timestamp" DESC);
CREATE INDEX medical_practice_logs_ts_idx     ON medical_practice_logs ("timestamp" DESC);

CREATE TABLE external_company_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  company_id           text,             -- companyId on create, doc id on revoke/delete
  company_name         text,
  action               text NOT NULL,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  user_id              text,
  client_id            text,
  affected_user_id     text,
  affected_user_email  text,
  users_deleted        integer,
  users_revoked        integer,
  status               text,
  ip_address           text,
  user_agent           text,
  metadata             jsonb,
  details              jsonb,
  "timestamp"          timestamptz NOT NULL,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX external_company_logs_entity_idx ON external_company_logs (company_id, "timestamp" DESC);
CREATE INDEX external_company_logs_ts_idx     ON external_company_logs ("timestamp" DESC);

CREATE TABLE company_admin_logs (
  id             text PRIMARY KEY,
  log_id         text,
  company_id     text,
  client_id      text,
  action         text NOT NULL,          -- user_config_updated | user_deleted
  description    text,
  performed_by   text,
  target_user_id text,
  metadata       jsonb,
  "timestamp"    timestamptz NOT NULL,
  extra          jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX company_admin_logs_company_idx ON company_admin_logs (company_id, "timestamp" DESC);

-- Written by auth/reset-password but never read anywhere (kept so the import has a home for them).
CREATE TABLE admin_logs (
  id                   text PRIMARY KEY,
  log_id               text,
  user_id              text,
  action               text,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  metadata             jsonb,
  "timestamp"          timestamptz,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE medical_user_logs (LIKE admin_logs INCLUDING ALL);

-- ---- Security / HIPAA audit ----------------------------------------------------------------

CREATE TABLE phi_access_logs (
  id            text PRIMARY KEY,
  user_id       text,                    -- uid, but may be an email or 'unknown'
  email         text,
  role          text,
  client_id     text,
  action        text NOT NULL,           -- view_patient | view_events | view_updates | view_board | view_file | update_item | submit_case | bulk_download | upload_file | delete_file | export_data
  resource_id   text,
  resource      text,
  resource_type text,                    -- patient | board
  description   text,
  ip_address    text,
  user_agent    text,
  "timestamp"   timestamptz NOT NULL,
  extra         jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX phi_access_logs_ts_idx     ON phi_access_logs ("timestamp" DESC);
CREATE INDEX phi_access_logs_user_idx   ON phi_access_logs (user_id, "timestamp" DESC);
CREATE INDEX phi_access_logs_client_idx ON phi_access_logs (client_id, "timestamp" DESC);

CREATE TABLE audit_logs (                -- PHI exports
  id                text PRIMARY KEY,
  action            text NOT NULL,       -- PHI_EXPORT
  export_type       text,                -- csv | xlsx | pdf
  record_count      integer,
  requested_count   integer,
  skipped_count     integer,
  column_count      integer,
  column_ids        text[],
  exported_item_ids text[],
  board_id          text,
  board_slug        text,
  client_id         text,
  user_id           text,
  email             text,
  role              text,
  ip_address        text,
  user_agent        text,
  "timestamp"       timestamptz NOT NULL,
  extra             jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_logs_ts_idx     ON audit_logs ("timestamp" DESC);
CREATE INDEX audit_logs_client_idx ON audit_logs (client_id, "timestamp" DESC);

CREATE TABLE item_update_logs (          -- Monday item edits made from the portal
  id              text PRIMARY KEY,
  item_id         text,
  item_name       text,
  board_id        text,
  board_slug      text,
  board_name      text,
  client_id       text,
  updated_by      text,
  user_role       text,
  user_id         text,
  columns_updated text[],
  column_details  jsonb,                 -- [{columnId, columnTitle, newValue}]
  success         boolean,
  "timestamp"     timestamptz NOT NULL,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX item_update_logs_item_idx   ON item_update_logs (item_id, "timestamp" DESC);
CREATE INDEX item_update_logs_client_idx ON item_update_logs (client_id, "timestamp" DESC);

CREATE TABLE failed_login_logs (
  id          text PRIMARY KEY,
  email       text,
  ip_address  text,
  reason      text,
  user_type   text,
  "timestamp" timestamptz NOT NULL,
  extra       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX failed_login_logs_ts_idx    ON failed_login_logs ("timestamp" DESC);
CREATE INDEX failed_login_logs_email_idx ON failed_login_logs (lower(email), "timestamp" DESC);
CREATE INDEX failed_login_logs_ip_idx    ON failed_login_logs (ip_address, "timestamp" DESC);
