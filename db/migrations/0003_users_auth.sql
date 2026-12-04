-- Users, sessions and auth helpers. Same conventions as 0001_core.sql.
-- Password hashes are copied as-is on import:
--   admins.password_hash         = scrypt hex (static salt)
--   portal users' password_hash  = bcrypt (legacy unsalted SHA-256, upgraded on login)
-- Company links hold the business id EXTCO-… (external_companies.company_id), not the doc id.

CREATE TABLE admins (
  id              text PRIMARY KEY,          -- lowercase email
  email           text NOT NULL,
  display_name    text,
  role            text,                      -- super_admin | admin
  password_hash   text,                      -- scrypt hex
  is_active       boolean,
  permissions     text[],                    -- ['all'] or AdminPermKey values
  created_by      text,
  created_at      timestamptz,
  updated_at      timestamptz,
  last_login_at   timestamptz,
  last_access_at  timestamptz,
  login_count     integer,
  mfa_enabled     boolean,
  mfa_phone       text,
  mfa_updated_at  timestamptz,
  phone           text,
  department      text,
  location        text,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX admins_role_idx ON admins (role);

-- ---- Portal users ------------------------------------------------------------------------------
-- internal_users, external_users and attorneys share most columns.

CREATE TABLE internal_users (
  id                               text PRIMARY KEY,
  user_id                          text,     -- Firebase Auth uid
  internal_user_id                 text,     -- INT-<ts>-<hex>
  client_id                        text,
  client_name                      text,
  name                             text,
  email                            text,
  phone                            text,
  role                             text,     -- provider | non-provider
  display_role                     text,
  status                           text,     -- pending | active | revoked | expired
  is_medical_practice_admin        boolean,
  password_hash                    text,
  temporary_password               text,
  password_expires_at              timestamptz,
  password_changed_at              timestamptz,
  password_history                 text[],
  must_change_password             boolean,
  invitation_token                 text,
  token_expires_at                 timestamptz,
  invited_by                       text,
  invited_by_user_id               text,
  invited_by_admin                 boolean,
  invited_by_practice              boolean,
  email_sent_at                    timestamptz,
  invitation_resent_at             timestamptz,
  invitation_resent_by             text,
  mfa_enabled                      boolean,
  mfa_phone                        text,
  mfa_updated_at                   timestamptz,
  mfa_updated_by                   text,
  first_login_at                   timestamptz,
  last_access_at                   timestamptz,
  last_portal_access_at            timestamptz,
  last_extension_access_at         timestamptz,
  login_count                      integer,
  documents_accessed               integer,
  activity_log                     jsonb,
  revoked_at                       timestamptz,
  revoked_by                       text,
  restored_at                      timestamptz,
  restored_by                      text,
  created_at                       timestamptz,
  updated_at                       timestamptz,
  extension_access                 boolean,
  extension_config_ids             text[],
  extension_default_config_id      text,
  extension_last_selected_config_id text,
  extension_last_applied_versions  jsonb,    -- configId -> version number
  extension_last_applied_at        timestamptz,
  extension_last_seen_at           timestamptz,
  migrated_from_external           boolean,
  previous_external_user_id        text,
  migrated_at                      timestamptz,
  migrated_by                      text,
  custom_dashboard_config          jsonb,
  extra                            jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX internal_users_email_idx  ON internal_users (lower(email));
CREATE INDEX internal_users_client_idx ON internal_users (client_id, status);
CREATE INDEX internal_users_uid_idx    ON internal_users (user_id);
CREATE INDEX internal_users_ext_cfg_idx ON internal_users USING gin (extension_config_ids);

CREATE TABLE external_users (
  id                          text PRIMARY KEY,
  user_id                     text,
  external_user_id            text,          -- EXT-<ts>-<hex>
  client_id                   text,
  client_name                 text,
  clients                     jsonb,         -- [{clientId, clientName, assignedAt}]
  name                        text,
  email                       text,
  phone                       text,
  role                        text,          -- provider | non-provider | company_admin
  display_role                text,
  custom_role_label           text,
  status                      text,
  company_id                  text,          -- EXTCO business id
  company_name                text,
  company_domain              text,
  is_company_admin            boolean,
  case_movers_portal_id       text,
  monday_item_id              text,
  monday_board_id             text,
  team_id                     text,
  team_name                   text,
  password_hash               text,
  temporary_password          text,
  password_expires_at         timestamptz,
  password_changed_at         timestamptz,
  password_history            text[],
  must_change_password        boolean,
  password_reset_by_admin_at  timestamptz,
  password_reset_by_admin     text,
  password_reset_email_sent_at timestamptz,
  invitation_token            text,
  token_expires_at            timestamptz,
  invited_by                  text,
  invited_by_user_id          text,
  invited_by_admin            boolean,
  invited_by_practice         boolean,
  email_sent_at               timestamptz,
  invitation_resent_at        timestamptz,
  invitation_resent_by        text,
  mfa_enabled                 boolean,
  mfa_phone                   text,
  mfa_updated_at              timestamptz,
  mfa_updated_by              text,
  first_login_at              timestamptz,
  last_access_at              timestamptz,
  last_access                 timestamptz,   -- legacy
  last_portal_access_at       timestamptz,
  last_extension_access_at    timestamptz,
  login_count                 integer,
  documents_accessed          integer,
  activity_log                jsonb,
  revoked_at                  timestamptz,
  revoked_by                  text,
  restored_at                 timestamptz,
  restored_by                 text,
  created_at                  timestamptz,
  updated_at                  timestamptz,
  custom_dashboard_config     jsonb,
  extra                       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX external_users_email_idx   ON external_users (lower(email));
CREATE INDEX external_users_client_idx  ON external_users (client_id, status);
CREATE INDEX external_users_company_idx ON external_users (company_id);
CREATE INDEX external_users_uid_idx     ON external_users (user_id);
CREATE INDEX external_users_portal_idx  ON external_users (case_movers_portal_id);

CREATE TABLE attorneys (
  id                          text PRIMARY KEY,
  user_id                     text,
  attorney_id                 text,          -- ATT-<ts>-<hex>
  name                        text,
  email                       text,
  phone                       text,
  role                        text,          -- attorney
  status                      text,
  cases_handled               integer,
  law_firm_id                 text,          -- EXTCO business id
  law_firm_name               text,
  law_firm_domain             text,
  law_firm_type               text,
  clients                     jsonb,         -- [{clientId, clientName, assignedAt}]
  client_id                   text,          -- primary = clients[0]
  client_name                 text,
  case_movers_portal_id       text,
  monday_item_id              text,
  monday_board_id             text,
  password_hash               text,
  temporary_password          text,
  password_expires_at         timestamptz,
  password_changed_at         timestamptz,
  password_history            text[],
  must_change_password        boolean,
  password_reset_by_admin_at  timestamptz,
  password_reset_by_admin     text,
  password_reset_email_sent_at timestamptz,
  invitation_token            text,
  token_expires_at            timestamptz,
  invited_by                  text,
  invited_by_user_id          text,
  invited_by_admin            boolean,
  invited_by_practice         boolean,
  email_sent_at               timestamptz,
  invitation_resent_at        timestamptz,
  invitation_resent_by        text,
  mfa_enabled                 boolean,
  mfa_phone                   text,
  mfa_updated_at              timestamptz,
  mfa_updated_by              text,
  first_login_at              timestamptz,
  last_access_at              timestamptz,
  last_portal_access_at       timestamptz,
  last_extension_access_at    timestamptz,
  login_count                 integer,
  documents_accessed          integer,
  activity_log                jsonb,
  revoked_at                  timestamptz,
  revoked_by                  text,
  restored_at                 timestamptz,
  restored_by                 text,
  created_at                  timestamptz,
  updated_at                  timestamptz,
  custom_dashboard_config     jsonb,
  extra                       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX attorneys_email_idx   ON attorneys (lower(email));
CREATE INDEX attorneys_client_idx  ON attorneys (client_id);
CREATE INDEX attorneys_firm_idx    ON attorneys (law_firm_id);
CREATE INDEX attorneys_uid_idx     ON attorneys (user_id);
CREATE INDEX attorneys_clients_idx ON attorneys USING gin (clients jsonb_path_ops);

-- Legacy user collections (no writer in the app today; kept so any existing docs have a home).
CREATE TABLE medical_users (
  id                      text PRIMARY KEY,  -- uid
  user_id                 text,
  email                   text,
  name                    text,
  custom_dashboard_config jsonb,
  extra                   jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX medical_users_email_idx ON medical_users (lower(email));

CREATE TABLE practice_users (
  id           text PRIMARY KEY,             -- uid
  user_id      text,
  practice_id  text,                         -- -> medical_practices
  role         text,
  display_name text,
  photo_url    text,
  title        text,
  created_at   timestamptz,
  updated_at   timestamptz,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE users (                         -- legacy UserProfile (lib/firebase.ts)
  id           text PRIMARY KEY,             -- uid
  uid          text,
  email        text,
  display_name text,
  role         text,                         -- attorney | medical | case_manager | funding
  organization text,
  phone_number text,
  has_2fa      boolean,
  created_at   timestamptz,
  updated_at   timestamptz,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- ---- Sessions ------------------------------------------------------------------------------------
-- Same base shape for all five; each adds who the session belongs to. Doc id = sessionId (raw token).

CREATE TABLE admin_sessions (
  id                  text PRIMARY KEY,
  session_id          text,
  created_at          timestamptz,
  expires_at          timestamptz,
  is_active           boolean,
  last_activity_at    timestamptz,
  ip_address          text,
  user_agent          text,
  login_method        text,                  -- credentials | credentials_mfa | extension-sso | impersonation
  mfa_verified        boolean,
  invalidated_at      timestamptz,
  invalidation_reason text,
  logged_out_at       timestamptz,
  expired_at          timestamptz,
  is_impersonation    boolean,
  read_only           boolean,
  impersonated_by     text,
  impersonated_at     timestamptz,
  csrf_token          text,
  -- owner
  admin_email         text,
  admin_id            text,
  email               text,
  name                text,
  role                text,
  metadata            jsonb,                 -- {browser, os, device} | {source:'extension'}
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX admin_sessions_owner_idx ON admin_sessions (admin_email, is_active, created_at);

CREATE TABLE internal_user_sessions (
  id                  text PRIMARY KEY,
  session_id          text,
  created_at          timestamptz,
  expires_at          timestamptz,
  is_active           boolean,
  last_activity_at    timestamptz,
  ip_address          text,
  user_agent          text,
  login_method        text,
  mfa_verified        boolean,
  invalidated_at      timestamptz,
  invalidation_reason text,
  logged_out_at       timestamptz,
  expired_at          timestamptz,
  is_impersonation    boolean,
  read_only           boolean,
  impersonated_by     text,
  impersonated_at     timestamptz,
  csrf_token          text,
  internal_user_id    text,
  user_id             text,
  email               text,
  name                text,
  user_name           text,
  role                text,
  client_id           text,
  client_name         text,
  is_medical_practice_admin boolean,
  available_clients   jsonb,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX internal_user_sessions_owner_idx ON internal_user_sessions (user_id, is_active, created_at);

CREATE TABLE external_user_sessions (
  id                  text PRIMARY KEY,
  session_id          text,
  created_at          timestamptz,
  expires_at          timestamptz,
  is_active           boolean,
  last_activity_at    timestamptz,
  ip_address          text,
  user_agent          text,
  login_method        text,
  mfa_verified        boolean,
  invalidated_at      timestamptz,
  invalidation_reason text,
  logged_out_at       timestamptz,
  expired_at          timestamptz,
  is_impersonation    boolean,
  read_only           boolean,
  impersonated_by     text,
  impersonated_at     timestamptz,
  csrf_token          text,
  external_user_id    text,
  user_id             text,
  email               text,
  name                text,
  role                text,
  display_role        text,
  client_id           text,
  client_name         text,
  company_id          text,
  company_name        text,
  company_domain      text,
  is_company_admin    boolean,
  available_clients   jsonb,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX external_user_sessions_owner_idx  ON external_user_sessions (user_id, is_active, created_at);
CREATE INDEX external_user_sessions_entity_idx ON external_user_sessions (external_user_id);
CREATE INDEX external_user_sessions_email_idx  ON external_user_sessions (lower(email));

CREATE TABLE attorney_sessions (
  id                  text PRIMARY KEY,
  session_id          text,
  created_at          timestamptz,
  expires_at          timestamptz,
  is_active           boolean,
  last_activity_at    timestamptz,
  ip_address          text,
  user_agent          text,
  login_method        text,
  mfa_verified        boolean,
  invalidated_at      timestamptz,
  invalidation_reason text,
  logged_out_at       timestamptz,
  expired_at          timestamptz,
  is_impersonation    boolean,
  read_only           boolean,
  impersonated_by     text,
  impersonated_at     timestamptz,
  csrf_token          text,
  attorney_id         text,
  user_id             text,
  email               text,
  name                text,
  role                text,
  client_id           text,
  client_name         text,
  law_firm_id         text,
  law_firm_name       text,
  law_firm_domain     text,
  is_attorney         boolean,
  available_clients   jsonb,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX attorney_sessions_owner_idx ON attorney_sessions (user_id, is_active, created_at);

CREATE TABLE practice_sessions (
  id                  text PRIMARY KEY,
  session_id          text,
  created_at          timestamptz,
  expires_at          timestamptz,
  is_active           boolean,
  last_activity_at    timestamptz,
  ip_address          text,
  user_agent          text,
  login_method        text,
  mfa_verified        boolean,
  invalidated_at      timestamptz,
  invalidation_reason text,
  logged_out_at       timestamptz,
  expired_at          timestamptz,
  is_impersonation    boolean,
  read_only           boolean,
  impersonated_by     text,
  impersonated_at     timestamptz,
  csrf_token          text,
  client_id           text,
  user_id             text,
  email               text,
  practice_name       text,
  name                text,
  role                text,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX practice_sessions_owner_idx ON practice_sessions (user_id, is_active, created_at);

-- ---- Auth helpers --------------------------------------------------------------------------------

CREATE TABLE trusted_devices (
  id           text PRIMARY KEY,
  email        text,
  user_type    text,                         -- admin | attorney | external | internal | medical_practice
  device_token text,
  device_id    text,                         -- queried by some logins but never written today
  user_id      text,                         -- same
  user_agent   text,
  ip_address   text,
  created_at   timestamptz,
  expires_at   timestamptz,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX trusted_devices_lookup_idx ON trusted_devices (lower(email), device_token);

CREATE TABLE mfa_codes (
  id           text PRIMARY KEY,             -- = mfaSessionId
  email        text,
  user_type    text,
  code         text,                         -- SHA-256 of the 6-digit code
  phone_number text,
  created_at   timestamptz,
  expires_at   timestamptz,
  verified     boolean,
  verified_at  timestamptz,
  attempts     integer,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE mfa_pre_auth_tokens (
  id                   text PRIMARY KEY,     -- = token
  token                text,
  email                text,
  user_type            text,
  must_change_password boolean,
  created_at           timestamptz,
  expires_at           timestamptz,
  used                 boolean,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE password_reset_tokens (
  id         text PRIMARY KEY,               -- = token
  email      text,
  token      text,
  created_at timestamptz,
  expires_at timestamptz,
  used       boolean,
  used_at    timestamptz,
  extra      jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX password_reset_tokens_expiry_idx ON password_reset_tokens (expires_at);

CREATE TABLE rate_limits (
  id           text PRIMARY KEY,             -- key with / and . replaced by _
  key          text,
  attempts     integer,
  window_start timestamptz,
  last_attempt timestamptz,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);
