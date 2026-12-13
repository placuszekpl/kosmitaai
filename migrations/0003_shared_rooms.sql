CREATE TABLE IF NOT EXISTS shared_rooms (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES snap_users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shared_rooms_updated_idx ON shared_rooms(updated_at DESC);

CREATE TABLE IF NOT EXISTS shared_room_members (
  room_id TEXT NOT NULL REFERENCES shared_rooms(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES snap_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX IF NOT EXISTS shared_room_members_user_idx ON shared_room_members(user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS shared_room_messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES shared_rooms(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES snap_users(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shared_room_messages_room_created_idx ON shared_room_messages(room_id, created_at DESC);
