CREATE TABLE IF NOT EXISTS upload_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  submitter_email TEXT NOT NULL,
  title TEXT,
  slug TEXT,
  author_id TEXT,
  webflow_item_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  error_message TEXT,
  asset_ids TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_upload_log_created ON upload_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_upload_log_email ON upload_log (submitter_email);
