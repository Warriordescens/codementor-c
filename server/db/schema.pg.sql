-- CodeMentor C — Esquema PostgreSQL 16 (Docker Desktop)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  auth0_id TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'teacher', 'student')),
  class_group TEXT NOT NULL DEFAULT '1º DAW',
  pedagogy_mode TEXT DEFAULT NULL CHECK (pedagogy_mode IN ('analogies', 'socratic', 'c_memory') OR pedagogy_mode IS NULL),
  is_simulated INTEGER NOT NULL DEFAULT 0,
  avatar_color TEXT NOT NULL DEFAULT '#6366f1',
  created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS challenges (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  order_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  concept TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  description TEXT NOT NULL,
  goal_summary TEXT NOT NULL,
  c_wrapper_top TEXT NOT NULL,
  c_wrapper_bottom TEXT NOT NULL,
  initial_blocks_json TEXT NOT NULL,
  test_cases_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  blocks_json TEXT NOT NULL,
  generated_c_code TEXT NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  error_tag TEXT,
  error_summary TEXT,
  test_results_json TEXT NOT NULL,
  viewed_c_code INTEGER NOT NULL DEFAULT 0,
  changed_blocks_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS analytics (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL DEFAULT 0,
  passed INTEGER NOT NULL DEFAULT 0,
  behavior_status TEXT NOT NULL DEFAULT 'reasoning' CHECK (behavior_status IN ('reasoning', 'stuck', 'guessing')),
  last_error_tag TEXT,
  repeated_error_count INTEGER NOT NULL DEFAULT 0,
  rapid_burst_count INTEGER NOT NULL DEFAULT 0,
  c_code_toggles INTEGER NOT NULL DEFAULT 0,
  viewed_c_code INTEGER NOT NULL DEFAULT 0,
  chat_count INTEGER NOT NULL DEFAULT 0,
  last_submission_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  UNIQUE (user_id, challenge_id)
);

CREATE TABLE IF NOT EXISTS chat_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('student', 'ai', 'teacher')),
  sender_name TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  pedagogy_mode TEXT,
  diagnosis_json TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE INDEX IF NOT EXISTS idx_submissions_user_challenge ON submissions(user_id, challenge_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_user ON analytics(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_logs_user_challenge ON chat_logs(user_id, challenge_id, created_at ASC);
