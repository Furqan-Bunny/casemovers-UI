-- External companies (law firms etc.), reports, notifications, sync and audit-monitor state.
-- Same conventions as 0001_core.sql.

CREATE TABLE external_companies (
  id                               text PRIMARY KEY,   -- Firestore auto id (customDashboardConfig.companyDocId, MFA routes use this)
  company_id                       text,               -- business key EXTCO-<ms>-<hex> (most lookups use this)
  client_id                        text,               -- primary practice (legacy, = clients[0].clientId)
  clients                          jsonb,              -- [{clientId, clientName, assignedAt, companyMondayItemId?, companyMondayBoardId?}]
  company_name                     text,
  company_domain                   text,
  company_type                     text,               -- law_firm | insurance | medical_group | other | free text
  admin_name                       text,
  admin_email                      text,
  admin_phone                      text,
  admin_user_id                    text,               -- Firebase Auth uid
  status                           text,               -- pending | active | revoked | suspended
  access_level                     text,               -- company_wide
  mfa_enabled                      boolean,
  mfa_phone                        text,
  mfa_updated_at                   timestamptz,
  mfa_updated_by                   text,
  invitation_token                 text,
  token_expires_at                 timestamptz,
  password_expires_at              timestamptz,
  temporary_password               text,               -- bcrypt hash
  must_change_password             boolean,
  invited_by                       text,
  invited_by_user_id               text,
  created_at                       timestamptz,
  updated_at                       timestamptz,
  activated_at                     timestamptz,
  suspended_at                     timestamptz,
  suspended_by                     text,
  revoked_at                       timestamptz,
  revoked_by                       text,
  total_users                      integer,
  active_users                     integer,
  last_activity_at                 timestamptz,
  email_sent_at                    timestamptz,
  monday_item_id                   text,
  monday_board_id                  text,
  case_movers_portal_id            text,               -- CMP-<12 hex>
  custom_dashboard_config          jsonb,
  widget_layout                    jsonb,              -- widgetId -> {x,y,w,h}
  widget_layout_updated_at         timestamptz,
  widget_layout_updated_by         text,
  submit_case_config               jsonb,              -- {enabled, allowedClientIds[], defaultClientId, userSelectable}
  submit_case_page_enabled         boolean,
  submit_case_form_config_by_client jsonb,             -- clientId -> {enabled, nameTemplate, fields[], updatedAt, updatedBy}
  extra                            jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX external_companies_company_id_idx  ON external_companies (company_id);
CREATE INDEX external_companies_domain_idx      ON external_companies (lower(company_domain));
CREATE INDEX external_companies_portal_id_idx   ON external_companies (case_movers_portal_id);
CREATE INDEX external_companies_admin_email_idx ON external_companies (lower(admin_email));
CREATE INDEX external_companies_client_idx      ON external_companies (client_id, status);
CREATE INDEX external_companies_type_idx        ON external_companies (company_type);

CREATE TABLE custom_reports (
  id                 text PRIMARY KEY,                 -- rpt_<ms>_<hex>
  client_id          text NOT NULL,
  name               text NOT NULL,
  description        text,
  data_source        text,                             -- monday | portal | combined
  report_type        text,                             -- table | chart
  chart_type         text,                             -- bar | line | pie | donut | area
  selected_fields    text[],
  field_labels       jsonb,
  selected_board_ids text[],
  filters            jsonb,                            -- [{field, operator, value}]
  group_by           text[],
  order_by           jsonb,                            -- [{field, direction}]
  schedule           jsonb,                            -- {enabled, frequency, time, timezone, recipients[], dayOfWeek?, monthlyMode?, dayOfMonth?}
  is_active          boolean,
  created_at         timestamptz,
  updated_at         timestamptz,
  created_by         text,
  created_by_type    text,
  created_by_name    text,
  updated_by         text,
  last_run           timestamptz,
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX custom_reports_client_idx ON custom_reports (client_id);
CREATE INDEX custom_reports_active_idx ON custom_reports (is_active);

-- Firestore subcollection customReports/{reportId}/runs
CREATE TABLE custom_report_runs (
  report_id         text NOT NULL,                     -- parent doc id
  id                text NOT NULL,                     -- run_<sha1 prefix>
  report_name       text,
  client_id         text,
  trigger           text,                              -- scheduled | manual
  status            text,                              -- sent | partial | failed | downloaded
  recipient_count   integer,
  recipients        text[],
  row_count         integer,
  failed_recipients text[],
  error             text,
  run_by            text,
  created_at        timestamptz,
  extra             jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (report_id, id)
);
CREATE INDEX custom_report_runs_recent_idx ON custom_report_runs (report_id, created_at DESC);

CREATE TABLE saved_filters (
  id          text PRIMARY KEY,
  user_id     text,                                    -- polymorphic: attorney / external / internal / practice user, see user_role
  attorney_id text,                                    -- legacy attorney docs
  user_email  text,
  user_role   text,
  name        text NOT NULL,
  board_slug  text,
  filters     jsonb,                                   -- SearchFilter[]
  is_default  boolean NOT NULL DEFAULT false,
  created_at  timestamptz,
  updated_at  timestamptz,
  extra       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX saved_filters_user_idx     ON saved_filters (user_id, board_slug);
CREATE INDEX saved_filters_attorney_idx ON saved_filters (attorney_id, board_slug);

CREATE TABLE notifications (
  id          text PRIMARY KEY,
  user_id     text NOT NULL,                           -- Firebase Auth uid
  user_type   text,                                    -- medical_practice
  type        text,                                    -- activity_report
  title       text,
  message     text,
  link        text,
  read        boolean NOT NULL DEFAULT false,
  report_id   text,
  report_date text,
  client_id   text,
  created_at  timestamptz,
  extra       jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX notifications_user_idx ON notifications (user_id, user_type, created_at DESC);

CREATE TABLE sync_status (
  id                 text PRIMARY KEY,                 -- = clientId
  current_status     text,                             -- syncing | idle | error
  last_sync_time     timestamptz,
  sync_in_progress   boolean,
  current_progress   jsonb,                            -- {totalBoards, processedBoards, currentBoard?}
  last_sync_duration integer,                          -- ms
  last_error         text,
  stats              jsonb,
  boards_info        jsonb,                            -- legacy
  extra              jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE sync_history (
  id              text PRIMARY KEY,                    -- sync_<ms>_<hex>
  client_id       text NOT NULL,
  sync_type       text,                                -- full | incremental
  start_time      timestamptz,
  end_time        timestamptz,
  duration        integer,                             -- ms
  items_processed jsonb,
  board_stats     jsonb,
  errors          jsonb,
  triggered_by    text,
  extra           jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX sync_history_client_idx ON sync_history (client_id, start_time DESC);

CREATE TABLE audit_monitor_state (
  id                  text PRIMARY KEY,                -- 'singleton'
  last_run_at         timestamptz,
  last_findings_count integer,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE audit_monitor_runs (
  id             text PRIMARY KEY,
  since          timestamptz,
  until          timestamptz,
  window_minutes integer,
  counts         jsonb,                                -- {failedLogins, phiAccessEvents, phiExports}
  findings       jsonb,                                -- [{severity, type, title, detail, count}]
  findings_count integer,
  ran_at         timestamptz,
  extra          jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX audit_monitor_runs_ran_at_idx ON audit_monitor_runs (ran_at DESC);

CREATE TABLE monday_activity_reports (
  id                     text PRIMARY KEY,             -- report-<clientId>-<date> (legacy report-<date>)
  report_date            text,                         -- YYYY-MM-DD
  admin_notes            text,
  highlights             text[],
  user_activities        jsonb,
  top_referral_sources   jsonb,
  top_refers_this_month  jsonb,
  top_refers_this_week   jsonb,
  top_refers_yesterday   jsonb,
  new_referrals_by_date  jsonb,
  total_referrals_count  integer,
  created_by             text,
  created_at             timestamptz,
  updated_at             timestamptz,
  published              boolean,
  client_id              text,
  client_name            text,
  extra                  jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX monday_activity_reports_client_idx ON monday_activity_reports (client_id, published, report_date DESC);
CREATE INDEX monday_activity_reports_updated_idx ON monday_activity_reports (updated_at DESC);

CREATE TABLE webhook_logs (                            -- no writer in the repo; shape inferred from readers
  id                   text PRIMARY KEY,
  client_id            text,
  action               text,
  description          text,
  performed_by         text,
  performed_by_user_id text,
  "timestamp"          timestamptz,
  extra                jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX webhook_logs_client_idx ON webhook_logs (client_id, "timestamp" DESC);
