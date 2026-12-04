-- Extension configs, intake forms, dashboard templates, caches and the synced Monday board copies.

CREATE TABLE extension_configs (
  id                    text PRIMARY KEY,
  client_id             text NOT NULL,
  name                  text NOT NULL,
  description           text,
  is_active             boolean,
  assigned_to_company   boolean,            -- missing = false
  version               integer,            -- latest published; missing = 1 (legacy)
  sha256                text,               -- missing + config present = legacy doc
  size_bytes            integer,
  compressed_bytes      integer,
  config_name           text,
  config_identifier     text,
  extension_min_version text,
  config                jsonb,              -- legacy inline JSON (ignored once sha256 exists)
  created_at            timestamptz,
  updated_at            timestamptz,
  created_by            text,
  updated_by            text,
  extra                 jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX extension_configs_client_idx ON extension_configs (client_id, is_active);
CREATE INDEX extension_configs_company_idx ON extension_configs (assigned_to_company) WHERE assigned_to_company;

-- Firestore subcollection extensionConfigs/{configId}/versions/{version}
CREATE TABLE extension_config_versions (
  config_id             text NOT NULL,
  id                    text NOT NULL,      -- String(version)
  version               integer NOT NULL,
  sha256                text,
  size_bytes            integer,
  compressed_bytes      integer,
  gzip                  bytea,              -- gzip of the config JSON (<= 900 KB)
  notes                 text,
  extension_min_version text,
  sanitize_report       jsonb,
  restored_from         integer,
  published_by          text,
  published_at          timestamptz,
  extra                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (config_id, id)
);

CREATE TABLE intake_form_configs (
  id                  text PRIMARY KEY,     -- = clientId
  client_id           text NOT NULL,
  form_name           text,
  supported_languages text[],
  default_language    text,
  pages               jsonb,                -- FormPage[] (types/intake.ts)
  is_default          boolean,
  created_at          timestamptz,
  updated_at          timestamptz,
  created_by          text,
  updated_by          text,
  extra               jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE dashboard_templates (
  id                      text PRIMARY KEY, -- 'lawFirm'
  name                    text,
  client_id               text,
  custom_dashboard_config jsonb,
  created_at              timestamptz,
  updated_at              timestamptz,
  updated_by              text,
  extra                   jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE system_cache (
  id            text PRIMARY KEY,           -- 'monday-activity-cache'
  report_data   jsonb,
  board_id      text,
  items_count   integer,
  cached_at     bigint,                     -- epoch ms (stored as a number in Firestore)
  cached_at_iso text,
  sync_duration text,
  sync_type     text,                       -- fast | full
  extra         jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- All synced_board_<boardId> collections land in one table (board_id = the <boardId> part).
CREATE TABLE synced_board_items (
  board_id         text NOT NULL,
  id               text NOT NULL,           -- monday_<itemId>
  monday_item_id   text,
  client_id        text,                    -- _clientId (the filter field)
  board_name       text,
  item_name        text,
  last_synced_at   timestamptz,
  sync_version     integer,
  monday_created_at text,                   -- Monday ISO string as stored
  monday_updated_at text,
  fields           jsonb,                   -- whitelisted mapped fields (patientName, status, …)
  custom_fields    jsonb,
  extra            jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (board_id, id)
);
CREATE INDEX synced_board_items_client_idx ON synced_board_items (client_id, board_id);

-- Names that exist only in rules or lookups (adminUsers, invitations, sessions) have no data and no table.
