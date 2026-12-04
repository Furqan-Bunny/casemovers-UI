-- CaseMovers portal: Postgres tables that mirror the Firestore collections, one table per collection.
--
-- Conventions (so the later Firestore import is a straight copy):
--   * id            = the Firestore document id (text). Never generated here.
--   * known fields  = typed columns, snake_case of the Firestore field name.
--   * nested maps / arrays of maps = jsonb (the app reads them as whole objects).
--   * extra jsonb   = every field of the document that has no column of its own, so an import never drops data.
--   * Firestore Timestamps -> timestamptz.
--   * No FOREIGN KEY constraints: Firestore has no referential integrity and real data has dangling ids
--     (e.g. clientId may hold either the clients doc id or the CLIENT-<ts>-<hex> field). Relationships are
--     documented in COMMENTs and indexed instead.

-- ============================================================================================
-- Practices (clients) and practice-scoped configuration
-- ============================================================================================

CREATE TABLE clients (
  id                          text PRIMARY KEY,
  client_id                   text,                 -- business id CLIENT-<ts>-<hex>; NOT the doc id
  name                        text NOT NULL,
  type                        text NOT NULL DEFAULT 'Medical Practice',
  email                       text,
  phone                       text,
  website                     text,
  emr                         text,
  specialties                 text[],
  address                     text,
  status                      text,                 -- pending | invited | active | inactive | connected
  primary_user_id             text,                 -- Firebase Auth uid
  invited_by                  text,
  created_at                  timestamptz,
  updated_at                  timestamptz,
  email_sent_at               timestamptz,
  first_login_at              timestamptz,
  last_login                  timestamptz,
  last_access_at              timestamptz,
  last_portal_access_at       timestamptz,
  last_extension_access_at    timestamptz,
  login_count                 integer,
  deactivated_at              timestamptz,
  deactivated_by              text,
  reactivated_at              timestamptz,
  reactivated_by              text,
  -- password / MFA
  temporary_password          text,                 -- bcrypt hash
  password_expires_at         timestamptz,
  token_expires_at            timestamptz,
  invitation_token            text,
  must_change_password        boolean,
  password_hash               text,                 -- bcrypt (legacy SHA-256 upgraded on login)
  password_history            text[],
  last_password_change        timestamptz,
  password_changed_at         timestamptz,
  mfa_enabled                 boolean,
  mfa_phone                   text,
  mfa_updated_at              timestamptz,
  mfa_updated_by              text,
  -- features / config
  intake_sms_enabled          boolean,              -- missing = true
  permissions                 jsonb,                -- {viewPatients, editPatients, viewReports, manageUsers, configureIntegrations}
  monday_config               jsonb,                -- {apiKey(encrypted), selectedBoards[], fieldMappings, customFields[], oauthApps[], ...}
  monday_integration          jsonb,                -- legacy
  monday                      jsonb,                -- legacy (monday.selectedBoards[].id)
  dashboard_configs           jsonb,                -- DashboardConfig[] (lib/types/dashboard.ts)
  custom_dashboard_config     jsonb,
  submit_case_form_config     jsonb,                -- legacy practice-level Submit Case form
  -- legacy alias fields still read as fallbacks
  practice_name               text,
  client_name                 text,
  company_name                text,
  practice_type               text,
  practice_email              text,
  contact_phone               text,
  location                    text,
  invited_at                  timestamptz,
  extra                       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX clients_email_idx           ON clients (lower(email));
CREATE INDEX clients_client_id_idx       ON clients (client_id);
CREATE INDEX clients_primary_user_id_idx ON clients (primary_user_id);
CREATE INDEX clients_created_at_idx      ON clients (created_at DESC);
COMMENT ON TABLE clients IS 'Firestore clients: medical practices. Other tables reference it through client_id (doc id, sometimes the CLIENT-… field).';

CREATE TABLE medical_practices (            -- legacy, read only (practiceName, name)
  id            text PRIMARY KEY,
  practice_name text,
  name          text,
  extra         jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE monday_configurations (        -- legacy, read only (selectedBoards[].id)
  id              text PRIMARY KEY,
  selected_boards jsonb,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE intake_tokens (
  id              text PRIMARY KEY,         -- = token (64 hex)
  token           text NOT NULL,
  client_id       text NOT NULL,
  monday_item_id  text,
  monday_board_id text,
  patient_name    text,                     -- AES-encrypted PHI
  patient_phone   text,                     -- AES-encrypted PHI
  attorney_name   text,                     -- AES-encrypted PHI
  status          text NOT NULL,            -- pending | completed | expired
  created_at      timestamptz NOT NULL,
  expires_at      timestamptz NOT NULL,
  completed_at    timestamptz,
  form_data       jsonb,
  sms_sent_at     timestamptz,
  sms_sid         text,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX intake_tokens_client_idx ON intake_tokens (client_id);

CREATE TABLE case_submissions (
  id                 text PRIMARY KEY,
  client_id          text NOT NULL,
  client_name        text,
  submitter_id       text,
  submitter_email    text,
  submitter_type     text,                  -- attorney | provider | non-provider | company_admin | medical_practice | …
  submitter_name     text,
  patient_name       text,
  date_of_birth      text,                  -- YYYY-MM-DD as stored (may be '')
  date_of_injury     text,
  referral_type      text,
  phone              text,
  phone_region       text,
  phone_number       text,
  address            text,
  patient_email      text,
  status             text NOT NULL,         -- pending | synced | failed | retry_pending
  sync_attempts      integer NOT NULL DEFAULT 0,
  monday_item_id     text,
  monday_board_id    text,
  monday_error       text,
  last_sync_attempt  timestamptz,
  synced_at          timestamptz,
  created_at         timestamptz,
  updated_at         timestamptz,
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX case_submissions_dup_idx ON case_submissions (client_id, date_of_birth);

CREATE TABLE case_submission_logs (
  id             text PRIMARY KEY,
  submission_id  text,
  action         text NOT NULL,             -- created | sync_failed
  client_id      text,
  submitted_by   text,
  user_role      text,
  user_id        text,
  patient_name   text,
  monday_item_id text,
  error          text,
  success        boolean,
  "timestamp"    timestamptz NOT NULL,
  extra          jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX case_submission_logs_submission_idx ON case_submission_logs (submission_id);
