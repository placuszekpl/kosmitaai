CREATE TABLE IF NOT EXISTS whatsapp_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO whatsapp_config (id, enabled, updated_at) VALUES (1, 0, 0);

CREATE TABLE IF NOT EXISTS whatsapp_processed_messages (
  message_id TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS whatsapp_processed_messages_received_idx
  ON whatsapp_processed_messages(received_at);
