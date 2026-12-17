CREATE TABLE IF NOT EXISTS snap_native_transfers (
  code_hash TEXT PRIMARY KEY,
  session_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS snap_native_transfers_expiry_idx ON snap_native_transfers(expires_at);
