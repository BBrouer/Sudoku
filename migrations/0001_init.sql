-- Scoreboard schema. Timestamps are milliseconds since the epoch.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  created_at INTEGER NOT NULL
);

-- One-time sign-in tokens (magic link) and codes; only hashes are stored.
CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX login_tokens_email ON login_tokens (email, created_at);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL
);

CREATE TABLE group_members (
  group_id TEXT NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user ON group_members (user_id);

-- The daily puzzle per date and level, the same for everyone. Loaded ahead of
-- time by scripts/seed-daily.ts; never served before its date.
CREATE TABLE daily_puzzles (
  date TEXT NOT NULL,
  level TEXT NOT NULL,
  givens TEXT NOT NULL,
  solution TEXT NOT NULL,
  PRIMARY KEY (date, level)
);

CREATE TABLE games (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  givens TEXT NOT NULL,
  daily_date TEXT,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  elapsed_ms INTEGER,
  mistakes INTEGER,
  hints INTEGER,
  score INTEGER
);
CREATE UNIQUE INDEX games_daily ON games (user_id, daily_date, level) WHERE daily_date IS NOT NULL;
CREATE INDEX games_user_finished ON games (user_id, finished_at);
