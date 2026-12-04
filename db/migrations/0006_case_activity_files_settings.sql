-- Data the new UI needs that the Firestore mirror did not cover (in the real product it lives in Monday):
-- board column definitions, item updates (comments) and their replies, item files (stored in S3),
-- platform settings, and account locks. Timeline events are derived from synced items + updates.

-- Column definitions per Monday board (title, type, status labels...). Monday's own column model.
CREATE TABLE board_columns (
  board_id   text NOT NULL,
  column_id  text NOT NULL,
  title      text NOT NULL,
  type       text NOT NULL,              -- name | status | date | text | long_text | numbers | phone | email | people | link | file | board_relation | mirror | checkbox
  position   integer NOT NULL DEFAULT 0,
  settings   jsonb NOT NULL DEFAULT '{}'::jsonb,   -- e.g. {"labels": {"In treatment": "#00c875"}} for status columns
  updated_at timestamptz NOT NULL DEFAULT now(),
  extra      jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (board_id, column_id)
);

-- Boards themselves (name/slug/purpose), so lists don't depend on per-practice JSON alone.
CREATE TABLE boards (
  id          text PRIMARY KEY,            -- Monday board id
  name        text NOT NULL,
  slug        text NOT NULL,
  purpose     text,
  workspace   text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  extra       jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Updates (comments) on an item, with one level of replies (parent_id), like Monday updates.
CREATE TABLE item_updates (
  id            text PRIMARY KEY,
  board_id      text NOT NULL,
  item_id       text NOT NULL,             -- synced_board_items.id
  client_id     text NOT NULL,
  parent_id     text,                      -- reply to another update
  author_kind   text,                      -- admin | practice | internal | external | attorney | monday
  author_id     text,
  author_name   text NOT NULL,
  author_email  text,
  author_role   text,
  body          text NOT NULL,             -- sanitized HTML (bold/italic/lists/links/mentions)
  mentions      text[] NOT NULL DEFAULT '{}',  -- names mentioned with @
  source        text,                      -- practice name / 'Monday.com'
  created_at    timestamptz NOT NULL DEFAULT now(),
  edited_at     timestamptz,
  deleted_at    timestamptz,
  extra         jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX item_updates_item_idx   ON item_updates (item_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX item_updates_parent_idx ON item_updates (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX item_updates_client_idx ON item_updates (client_id, created_at DESC);

-- Files attached to an item (a file column or an update). Bytes live in S3 under s3_key.
CREATE TABLE item_files (
  id           text PRIMARY KEY,
  board_id     text NOT NULL,
  item_id      text NOT NULL,
  client_id    text NOT NULL,
  column_id    text,                       -- file column, or NULL when attached to an update
  update_id    text,
  file_name    text NOT NULL,
  mime_type    text,
  size_bytes   bigint,
  s3_bucket    text NOT NULL,
  s3_key       text NOT NULL,
  sha256       text,
  uploaded_by  text,
  uploaded_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  deleted_by   text,
  extra        jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX item_files_item_idx ON item_files (item_id, column_id) WHERE deleted_at IS NULL;
CREATE INDEX item_files_client_idx ON item_files (client_id);

-- Platform-wide settings (admin security policy, notification defaults, ...). One row per key.
CREATE TABLE system_settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text
);

-- Account lock (temporary block without revoking access), on every account table.
ALTER TABLE internal_users ADD COLUMN locked_at timestamptz, ADD COLUMN locked_by text, ADD COLUMN lock_reason text;
ALTER TABLE external_users ADD COLUMN locked_at timestamptz, ADD COLUMN locked_by text, ADD COLUMN lock_reason text;
ALTER TABLE attorneys      ADD COLUMN locked_at timestamptz, ADD COLUMN locked_by text, ADD COLUMN lock_reason text;
ALTER TABLE clients        ADD COLUMN locked_at timestamptz, ADD COLUMN locked_by text, ADD COLUMN lock_reason text;
ALTER TABLE admins         ADD COLUMN locked_at timestamptz, ADD COLUMN locked_by text, ADD COLUMN lock_reason text;

-- Profile photos (S3 key) for every account kind.
ALTER TABLE internal_users ADD COLUMN avatar_key text;
ALTER TABLE external_users ADD COLUMN avatar_key text;
ALTER TABLE attorneys      ADD COLUMN avatar_key text;
ALTER TABLE clients        ADD COLUMN avatar_key text;
ALTER TABLE admins         ADD COLUMN avatar_key text;
