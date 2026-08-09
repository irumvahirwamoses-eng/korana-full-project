CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  base_role TEXT NOT NULL CHECK (base_role IN ('admin','helper','student')),
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'online',
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS credentials (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'day',
  date TEXT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_credentials_username ON credentials(username);

CREATE TABLE IF NOT EXISTS daily_rosters (
  id BIGSERIAL PRIMARY KEY,
  date TEXT NOT NULL,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_for_day TEXT NOT NULL CHECK (role_for_day IN ('helper','student')),
  created_at BIGINT NOT NULL,
  UNIQUE(date, user_id)
);
CREATE INDEX IF NOT EXISTS idx_roster_date ON daily_rosters(date);

CREATE TABLE IF NOT EXISTS rooms (
  id BIGSERIAL PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('global','help','dm')),
  name TEXT,
  help_request_id BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_members (
  id BIGSERIAL PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  UNIQUE(room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);

CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'text',
  body TEXT,
  file_id BIGINT,
  reply_to_id BIGINT,
  edited_at BIGINT,
  deleted_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, id);

CREATE TABLE IF NOT EXISTS room_reads (
  id BIGSERIAL PRIMARY KEY,
  room_id BIGINT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_id BIGINT NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL,
  UNIQUE(room_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_room_reads_user ON room_reads(user_id);

CREATE TABLE IF NOT EXISTS files (
  id BIGSERIAL PRIMARY KEY,
  storage_key TEXT NOT NULL,
  original_name TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  mime TEXT,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  room_id BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  file_id BIGINT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  uploaded_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  download_count BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_category ON projects(category);

CREATE TABLE IF NOT EXISTS announcements (
  id BIGSERIAL PRIMARY KEY,
  author_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  pinned INT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS help_requests (
  id BIGSERIAL PRIMARY KEY,
  requester_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  detail TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  claimed_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  room_id BIGINT,
  created_at BIGINT NOT NULL,
  claimed_at BIGINT,
  closed_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_help_status ON help_requests(status);

CREATE TABLE IF NOT EXISTS progress (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage_key TEXT NOT NULL,
  note TEXT,
  updated_at BIGINT NOT NULL,
  UNIQUE(user_id, stage_key)
);
