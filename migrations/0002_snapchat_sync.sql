CREATE TABLE IF NOT EXISTS snap_users (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS snap_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES snap_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS snap_sessions_user_idx ON snap_sessions(user_id);
CREATE INDEX IF NOT EXISTS snap_sessions_expiry_idx ON snap_sessions(expires_at);
CREATE TABLE IF NOT EXISTS snap_oauth_states (
  state_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS snap_oauth_states_expiry_idx ON snap_oauth_states(expires_at);
CREATE TABLE IF NOT EXISTS snap_conversations (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES snap_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  contents TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS snap_conversations_user_updated_idx ON snap_conversations(user_id, updated DESC);
