-- D1（SQLite）schema：与 MySQL 版 learning_* 表一一对应。
-- 差异：JSON 列存 TEXT；时间存 ISO8601 文本（UTC）；自增主键用 INTEGER PRIMARY KEY AUTOINCREMENT。

CREATE TABLE IF NOT EXISTS learning_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES learning_users (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_user ON learning_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_expiry ON learning_sessions (expires_at);

CREATE TABLE IF NOT EXISTS learning_model_configs (
  user_id TEXT PRIMARY KEY REFERENCES learning_users (id) ON DELETE CASCADE,
  base_url TEXT NOT NULL,
  model TEXT NOT NULL,
  api_key_ciphertext TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS learning_courses (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES learning_users (id) ON DELETE CASCADE,
  visibility TEXT NOT NULL DEFAULT 'private',
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  accent TEXT NOT NULL,
  icon TEXT NOT NULL,
  source TEXT NOT NULL,
  prompt TEXT,
  provenance_json TEXT,
  last_lesson_id TEXT,
  favorite INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learning_courses_owner ON learning_courses (owner_id);
CREATE INDEX IF NOT EXISTS idx_learning_courses_visibility ON learning_courses (visibility);

CREATE TABLE IF NOT EXISTS learning_course_preferences (
  user_id TEXT NOT NULL DEFAULT '',
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  favorite INTEGER NOT NULL DEFAULT 0,
  last_lesson_id TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, course_id)
);

CREATE TABLE IF NOT EXISTS learning_lessons (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  content_version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  duration INTEGER NOT NULL,
  type TEXT NOT NULL,
  intro TEXT NOT NULL,
  example TEXT NOT NULL,
  sections_json TEXT NOT NULL,
  key_points_json TEXT NOT NULL,
  quiz_json TEXT NOT NULL,
  quiz_items_json TEXT,
  objectives_json TEXT,
  citations_json TEXT,
  media_json TEXT,
  demos_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_learning_lessons_course ON learning_lessons (course_id, position);

CREATE TABLE IF NOT EXISTS learning_lesson_progress (
  user_id TEXT NOT NULL DEFAULT '',
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons (id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, course_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_lesson_progress_relations
  ON learning_lesson_progress (course_id, lesson_id);

CREATE TABLE IF NOT EXISTS learning_lesson_notes (
  user_id TEXT NOT NULL DEFAULT '',
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons (id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, course_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_learning_lesson_notes_relations ON learning_lesson_notes (course_id, lesson_id);

CREATE TABLE IF NOT EXISTS learning_quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES learning_users (id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons (id) ON DELETE CASCADE,
  item_index INTEGER NOT NULL,
  selected_index INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  duration_ms INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_item
  ON learning_quiz_attempts (user_id, course_id, lesson_id, item_index);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_created ON learning_quiz_attempts (user_id, created_at);

CREATE TABLE IF NOT EXISTS learning_review_items (
  user_id TEXT NOT NULL DEFAULT '',
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons (id) ON DELETE CASCADE,
  item_index INTEGER NOT NULL,
  box INTEGER NOT NULL DEFAULT 1,
  due_at TEXT NOT NULL,
  last_result INTEGER,
  updated_at TEXT NOT NULL,
  stability REAL,
  difficulty REAL,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  state INTEGER NOT NULL DEFAULT 0,
  scheduled_days INTEGER NOT NULL DEFAULT 0,
  last_review TEXT,
  PRIMARY KEY (user_id, course_id, lesson_id, item_index)
);
CREATE INDEX IF NOT EXISTS idx_review_due ON learning_review_items (user_id, due_at);

CREATE TABLE IF NOT EXISTS learning_lesson_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id TEXT NOT NULL REFERENCES learning_courses (id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL REFERENCES learning_lessons (id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  duration INTEGER NOT NULL,
  type TEXT NOT NULL,
  intro TEXT NOT NULL,
  example TEXT NOT NULL,
  sections_json TEXT NOT NULL,
  key_points_json TEXT NOT NULL,
  quiz_json TEXT NOT NULL,
  quiz_items_json TEXT,
  objectives_json TEXT,
  citations_json TEXT,
  media_json TEXT,
  demos_json TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (lesson_id, version)
);
CREATE INDEX IF NOT EXISTS idx_lesson_versions_lesson ON learning_lesson_versions (lesson_id, version);

CREATE TABLE IF NOT EXISTS learning_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES learning_users (id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learning_events_user_time ON learning_events (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_learning_events_type ON learning_events (event_type);

CREATE TABLE IF NOT EXISTS learning_generation_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES learning_users (id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'generation',
  status TEXT NOT NULL,
  stage TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  course_json TEXT,
  input_json TEXT,
  result_json TEXT,
  error TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  lease_until TEXT,
  worker_id TEXT,
  next_run_at TEXT,
  heartbeat_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_user ON learning_generation_jobs (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_generation_jobs_status ON learning_generation_jobs (status, next_run_at);

CREATE TABLE IF NOT EXISTS learning_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON learning_rate_limits (expires_at);

CREATE TABLE IF NOT EXISTS learning_meta (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
