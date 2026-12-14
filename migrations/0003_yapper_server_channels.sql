CREATE TABLE IF NOT EXISTS yapper_server_channels (
  server_id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
