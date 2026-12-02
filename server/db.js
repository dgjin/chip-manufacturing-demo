import { createHash, randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { config } from './config.js';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import { getSessionMaxAge, hashPassword, verifyPassword } from './auth.js';
import { runMigrations } from './migrations.js';
import { decryptApiKey, encryptApiKey } from './modelConfig.js';

const databaseName = config.db.name;

const connectionConfig = {
  host: config.db.host,
  port: config.db.port,
  timezone: 'Z',
  charset: 'utf8mb4',
};

let pool;

import { HttpError } from './errors.js';
import { encodeOrder, encodeSelection, isAnswerCorrect } from './quizGrading.js';

export { HttpError };

async function ensureColumn(table, column, definition) {
  const [rows] = await getPool().query(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [databaseName, table, column]
  );
  if (Number(rows[0].count) > 0) return;
  await getPool().query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
}

async function ensurePrimaryKey(table, columns) {
  const [rows] = await getPool().query(
    `SELECT COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND CONSTRAINT_NAME = 'PRIMARY'
     ORDER BY ORDINAL_POSITION`,
    [databaseName, table]
  );
  const current = rows.map((row) => row.COLUMN_NAME);
  if (
    current.length === columns.length &&
    current.every((column, index) => column === columns[index])
  ) {
    return;
  }
  const supportIndex = `idx_${table}_relations`;
  const [indexRows] = await getPool().query(
    `SELECT COUNT(*) AS count FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [databaseName, table, supportIndex]
  );
  if (Number(indexRows[0].count) === 0) {
    const relationColumns = columns
      .slice(1)
      .map((column) => `\`${column}\``)
      .join(', ');
    await getPool().query(
      `ALTER TABLE \`${table}\` ADD INDEX \`${supportIndex}\` (${relationColumns})`
    );
  }
  const primaryKey = columns.map((column) => `\`${column}\``).join(', ');
  await getPool().query(
    `ALTER TABLE \`${table}\` DROP PRIMARY KEY, ADD PRIMARY KEY (${primaryKey})`
  );
}

export async function initializeDatabase() {
  if (!config.db.skipCreate) {
    const admin = await mysql.createConnection({
      ...connectionConfig,
      user: 'root',
      password: config.db.rootPassword,
      multipleStatements: false,
    });
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await admin.end();
  }

  pool = mysql.createPool({
    ...connectionConfig,
    database: databaseName,
    user: config.db.user,
    password: config.db.password || config.db.rootPassword,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_users (
      id VARCHAR(36) PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE,
      display_name VARCHAR(50) NOT NULL,
      password_hash VARCHAR(512) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX idx_learning_sessions_user (user_id),
      INDEX idx_learning_sessions_expiry (expires_at),
      CONSTRAINT fk_learning_sessions_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_model_configs (
      user_id VARCHAR(36) PRIMARY KEY,
      base_url VARCHAR(500) NOT NULL,
      model VARCHAR(200) NOT NULL,
      api_key_ciphertext TEXT NOT NULL,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      CONSTRAINT fk_learning_model_configs_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_courses (
      id VARCHAR(100) PRIMARY KEY,
      owner_id VARCHAR(36) NULL,
      visibility VARCHAR(20) NOT NULL DEFAULT 'private',
      title VARCHAR(255) NOT NULL,
      topic VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      description TEXT NOT NULL,
      difficulty VARCHAR(20) NOT NULL,
      accent VARCHAR(20) NOT NULL,
      icon VARCHAR(40) NOT NULL,
      source VARCHAR(20) NOT NULL,
      prompt TEXT NULL,
      provenance_json JSON NULL,
      last_lesson_id VARCHAR(120) NULL,
      favorite TINYINT(1) NOT NULL DEFAULT 0,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      INDEX idx_learning_courses_owner (owner_id),
      INDEX idx_learning_courses_visibility (visibility)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn('learning_lessons', 'simulation_json', 'TEXT NULL');
  await ensureColumn('learning_courses', 'owner_id', 'VARCHAR(36) NULL AFTER id');
  await ensureColumn(
    'learning_courses',
    'visibility',
    "VARCHAR(20) NOT NULL DEFAULT 'private' AFTER owner_id"
  );
  await ensureColumn('learning_courses', 'provenance_json', 'JSON NULL AFTER prompt');
  await getPool().execute(
    "UPDATE learning_courses SET visibility = 'shared' WHERE source = 'sample'"
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_course_preferences (
      user_id VARCHAR(36) NOT NULL DEFAULT '',
      course_id VARCHAR(100) NOT NULL,
      favorite TINYINT(1) NOT NULL DEFAULT 0,
      last_lesson_id VARCHAR(120) NULL,
      updated_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id, course_id),
      CONSTRAINT fk_learning_preferences_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_lessons (
      id VARCHAR(120) PRIMARY KEY,
      course_id VARCHAR(100) NOT NULL,
      position INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      duration INT NOT NULL,
      type VARCHAR(30) NOT NULL,
      intro TEXT NOT NULL,
      example TEXT NOT NULL,
      sections_json JSON NOT NULL,
      key_points_json JSON NOT NULL,
      content_version INT NOT NULL DEFAULT 1,
      quiz_json JSON NOT NULL,
      quiz_items_json JSON NULL,
      objectives_json JSON NULL,
      citations_json JSON NULL,
      media_json JSON NULL,
      demos_json JSON NULL,
      INDEX idx_learning_lessons_course (course_id, position),
      CONSTRAINT fk_learning_lessons_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn('learning_lessons', 'demos_json', 'JSON NULL AFTER media_json');
  await ensureColumn('learning_lessons', 'quiz_items_json', 'JSON NULL AFTER quiz_json');
  await ensureColumn('learning_lessons', 'objectives_json', 'JSON NULL AFTER quiz_items_json');
  await ensureColumn('learning_lessons', 'citations_json', 'JSON NULL AFTER objectives_json');
  await ensureColumn(
    'learning_lessons',
    'content_version',
    'INT NOT NULL DEFAULT 1 AFTER position'
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_lesson_progress (
      user_id VARCHAR(36) NOT NULL DEFAULT '',
      course_id VARCHAR(100) NOT NULL,
      lesson_id VARCHAR(120) NOT NULL,
      completed_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id, course_id, lesson_id),
      CONSTRAINT fk_learning_progress_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE,
      CONSTRAINT fk_learning_progress_lesson FOREIGN KEY (lesson_id)
        REFERENCES learning_lessons (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await ensureColumn(
    'learning_lesson_progress',
    'user_id',
    "VARCHAR(36) NOT NULL DEFAULT '' FIRST"
  );
  await ensurePrimaryKey('learning_lesson_progress', ['user_id', 'course_id', 'lesson_id']);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_lesson_notes (
      user_id VARCHAR(36) NOT NULL DEFAULT '',
      course_id VARCHAR(100) NOT NULL,
      lesson_id VARCHAR(120) NOT NULL,
      note TEXT NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id, course_id, lesson_id),
      CONSTRAINT fk_learning_notes_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE,
      CONSTRAINT fk_learning_notes_lesson FOREIGN KEY (lesson_id)
        REFERENCES learning_lessons (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await ensureColumn('learning_lesson_notes', 'user_id', "VARCHAR(36) NOT NULL DEFAULT '' FIRST");
  await ensurePrimaryKey('learning_lesson_notes', ['user_id', 'course_id', 'lesson_id']);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_quiz_attempts (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      course_id VARCHAR(100) NOT NULL,
      lesson_id VARCHAR(120) NOT NULL,
      item_index INT NOT NULL,
      selected_index INT NOT NULL,
      correct TINYINT(1) NOT NULL,
      duration_ms INT NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX idx_quiz_attempts_user_item (user_id, course_id, lesson_id, item_index),
      INDEX idx_quiz_attempts_user_created (user_id, created_at),
      CONSTRAINT fk_quiz_attempts_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE,
      CONSTRAINT fk_quiz_attempts_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE,
      CONSTRAINT fk_quiz_attempts_lesson FOREIGN KEY (lesson_id)
        REFERENCES learning_lessons (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_review_items (
      user_id VARCHAR(36) NOT NULL,
      course_id VARCHAR(100) NOT NULL,
      lesson_id VARCHAR(120) NOT NULL,
      item_index INT NOT NULL,
      box TINYINT NOT NULL DEFAULT 1,
      stability DOUBLE NULL,
      difficulty DOUBLE NULL,
      reps INT NOT NULL DEFAULT 0,
      lapses INT NOT NULL DEFAULT 0,
      state TINYINT NOT NULL DEFAULT 0,
      scheduled_days INT NOT NULL DEFAULT 0,
      last_review DATETIME(3) NULL,
      due_at DATETIME(3) NOT NULL,
      last_result TINYINT(1) NULL,
      updated_at DATETIME(3) NOT NULL,
      PRIMARY KEY (user_id, course_id, lesson_id, item_index),
      INDEX idx_review_due (user_id, due_at),
      CONSTRAINT fk_review_items_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE,
      CONSTRAINT fk_review_items_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE,
      CONSTRAINT fk_review_items_lesson FOREIGN KEY (lesson_id)
        REFERENCES learning_lessons (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn('learning_review_items', 'stability', 'DOUBLE NULL');
  await ensureColumn('learning_review_items', 'difficulty', 'DOUBLE NULL');
  await ensureColumn('learning_review_items', 'reps', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('learning_review_items', 'lapses', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('learning_review_items', 'state', 'TINYINT NOT NULL DEFAULT 0');
  await ensureColumn('learning_review_items', 'scheduled_days', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('learning_review_items', 'last_review', 'DATETIME(3) NULL');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_lesson_versions (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      course_id VARCHAR(100) NOT NULL,
      lesson_id VARCHAR(120) NOT NULL,
      version INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      duration INT NOT NULL,
      type VARCHAR(30) NOT NULL,
      intro TEXT NOT NULL,
      example TEXT NOT NULL,
      sections_json JSON NOT NULL,
      key_points_json JSON NOT NULL,
      quiz_json JSON NOT NULL,
      quiz_items_json JSON NULL,
      objectives_json JSON NULL,
      citations_json JSON NULL,
      media_json JSON NULL,
      demos_json JSON NULL,
      created_by VARCHAR(36) NULL,
      created_at DATETIME(3) NOT NULL,
      UNIQUE KEY uniq_lesson_version (lesson_id, version),
      INDEX idx_lesson_versions_lesson (lesson_id, version),
      CONSTRAINT fk_lesson_versions_course FOREIGN KEY (course_id)
        REFERENCES learning_courses (id) ON DELETE CASCADE,
      CONSTRAINT fk_lesson_versions_lesson FOREIGN KEY (lesson_id)
        REFERENCES learning_lessons (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_events (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      event_type VARCHAR(50) NOT NULL,
      payload_json JSON NULL,
      created_at DATETIME(3) NOT NULL,
      INDEX idx_learning_events_user_time (user_id, created_at),
      INDEX idx_learning_events_type (event_type),
      CONSTRAINT fk_learning_events_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_generation_jobs (
      id VARCHAR(36) PRIMARY KEY,
      user_id VARCHAR(36) NOT NULL,
      type VARCHAR(20) NOT NULL DEFAULT 'generation',
      status VARCHAR(20) NOT NULL,
      stage VARCHAR(20) NOT NULL,
      completed INT NOT NULL DEFAULT 0,
      total INT NOT NULL DEFAULT 0,
      input_json JSON NULL,
      course_json JSON NULL,
      result_json JSON NULL,
      error TEXT NULL,
      attempts INT NOT NULL DEFAULT 0,
      max_attempts INT NOT NULL DEFAULT 3,
      cancel_requested TINYINT(1) NOT NULL DEFAULT 0,
      lease_until DATETIME(3) NULL,
      worker_id VARCHAR(80) NULL,
      next_run_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      INDEX idx_generation_jobs_user (user_id, created_at),
      INDEX idx_generation_jobs_queue (status, next_run_at),
      INDEX idx_generation_jobs_lease (status, lease_until),
      CONSTRAINT fk_generation_jobs_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await ensureColumn(
    'learning_generation_jobs',
    'type',
    "VARCHAR(20) NOT NULL DEFAULT 'generation'"
  );
  await ensureColumn('learning_generation_jobs', 'input_json', 'JSON NULL');
  await ensureColumn('learning_generation_jobs', 'result_json', 'JSON NULL');
  await ensureColumn('learning_generation_jobs', 'attempts', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('learning_generation_jobs', 'max_attempts', 'INT NOT NULL DEFAULT 3');
  await ensureColumn(
    'learning_generation_jobs',
    'cancel_requested',
    'TINYINT(1) NOT NULL DEFAULT 0'
  );
  await ensureColumn('learning_generation_jobs', 'lease_until', 'DATETIME(3) NULL');
  await ensureColumn('learning_generation_jobs', 'worker_id', 'VARCHAR(80) NULL');
  await ensureColumn('learning_generation_jobs', 'next_run_at', 'DATETIME(3) NULL');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS learning_meta (
      setting_key VARCHAR(80) PRIMARY KEY,
      setting_value VARCHAR(255) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(
    "INSERT IGNORE INTO learning_meta (setting_key, setting_value) VALUES ('legacy_data_claimed', '0')"
  );
  await runMigrations(pool);
  await pool.execute('DELETE FROM learning_rate_limits WHERE expires_at < ?', [new Date()]);
}

function getPool() {
  if (!pool) throw new Error('Database has not been initialized');
  return pool;
}

function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function isoDate(value) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function publicUser(row) {
  return { id: row.id, email: row.email, displayName: row.display_name };
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function transaction(work) {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function claimLegacyData(connection, userId) {
  await connection.execute(
    "INSERT IGNORE INTO learning_meta (setting_key, setting_value) VALUES ('legacy_data_claimed', '0')"
  );
  const [rows] = await connection.execute(
    "SELECT setting_value FROM learning_meta WHERE setting_key = 'legacy_data_claimed' FOR UPDATE"
  );
  if (rows[0]?.setting_value === '1') return;

  await connection.execute(
    `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
     SELECT '', id, favorite, last_lesson_id, updated_at FROM learning_courses
     ON DUPLICATE KEY UPDATE favorite = VALUES(favorite), last_lesson_id = VALUES(last_lesson_id)`
  );
  for (const table of [
    'learning_course_preferences',
    'learning_lesson_progress',
    'learning_lesson_notes',
  ]) {
    await connection.execute(`UPDATE \`${table}\` SET user_id = ? WHERE user_id = ''`, [userId]);
  }
  await connection.execute(
    "UPDATE learning_courses SET owner_id = ? WHERE owner_id IS NULL AND source <> 'sample'",
    [userId]
  );
  await connection.execute(
    "UPDATE learning_meta SET setting_value = '1' WHERE setting_key = 'legacy_data_claimed'"
  );
}

export async function registerUser({ email, displayName, password }) {
  const passwordHash = await hashPassword(password);
  const id = randomUUID();
  const now = new Date();
  try {
    return await transaction(async (connection) => {
      const user = { id, email, displayName };
      await connection.execute(
        `INSERT INTO learning_users (id, email, display_name, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, email, displayName, passwordHash, now, now]
      );
      await claimLegacyData(connection, id);
      return user;
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, '该邮箱已注册，请直接登录');
    throw error;
  }
}

export async function loginUser(email, password) {
  const [rows] = await getPool().execute('SELECT * FROM learning_users WHERE email = ?', [email]);
  if (!rows[0]) return null;
  const valid = await verifyPassword(password, rows[0].password_hash);
  return valid ? publicUser(rows[0]) : null;
}

export async function updateUserProfile(userId, displayName) {
  await getPool().execute(
    'UPDATE learning_users SET display_name = ?, updated_at = ? WHERE id = ?',
    [displayName, new Date(), userId]
  );
  const [rows] = await getPool().execute(
    'SELECT id, email, display_name FROM learning_users WHERE id = ?',
    [userId]
  );
  return rows[0] ? publicUser(rows[0]) : null;
}

export async function verifyUserPassword(userId, password) {
  const [rows] = await getPool().execute('SELECT password_hash FROM learning_users WHERE id = ?', [
    userId,
  ]);
  if (!rows[0]) return false;
  return verifyPassword(password, rows[0].password_hash);
}

export async function updateUserPassword(userId, password) {
  const hash = await hashPassword(password);
  await getPool().execute(
    'UPDATE learning_users SET password_hash = ?, updated_at = ? WHERE id = ?',
    [hash, new Date(), userId]
  );
}

export async function createSession(userId, token) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getSessionMaxAge() * 1000);
  await getPool().execute(
    'INSERT INTO learning_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    [tokenHash(token), userId, expiresAt, now]
  );
}

export async function getUserBySession(token) {
  if (!token) return null;
  const hash = tokenHash(token);
  const [rows] = await getPool().execute(
    `SELECT u.id, u.email, u.display_name, s.expires_at
     FROM learning_sessions s JOIN learning_users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [hash]
  );
  if (!rows[0]) return null;
  if (new Date(rows[0].expires_at).getTime() <= Date.now()) {
    await getPool().execute('DELETE FROM learning_sessions WHERE token_hash = ?', [hash]);
    return null;
  }
  return publicUser(rows[0]);
}

export async function deleteOtherSessions(userId, token) {
  if (!userId) return;
  await getPool().execute('DELETE FROM learning_sessions WHERE user_id = ? AND token_hash <> ?', [
    userId,
    tokenHash(token || ''),
  ]);
}

export async function deleteSession(token) {
  if (!token) return;
  await getPool().execute('DELETE FROM learning_sessions WHERE token_hash = ?', [tokenHash(token)]);
}

function publicModelConfig(row) {
  return {
    baseUrl: row.base_url,
    model: row.model,
    hasApiKey: Boolean(row.api_key_ciphertext),
    updatedAt: isoDate(row.updated_at),
  };
}

export async function getModelConfig(userId) {
  const [rows] = await getPool().execute('SELECT * FROM learning_model_configs WHERE user_id = ?', [
    userId,
  ]);
  return rows[0] ? publicModelConfig(rows[0]) : null;
}

export async function getModelCredentials(userId) {
  const [rows] = await getPool().execute('SELECT * FROM learning_model_configs WHERE user_id = ?', [
    userId,
  ]);
  if (!rows[0]) throw new HttpError(400, '请先配置你的大模型后再生成课程');
  try {
    return {
      baseUrl: rows[0].base_url,
      model: rows[0].model,
      apiKey: decryptApiKey(rows[0].api_key_ciphertext),
    };
  } catch {
    throw new HttpError(400, '已保存的模型密钥无法使用，请重新输入 API Key');
  }
}

export async function saveModelConfig(userId, { baseUrl, model, apiKey }) {
  const [rows] = await getPool().execute(
    'SELECT api_key_ciphertext FROM learning_model_configs WHERE user_id = ?',
    [userId]
  );
  const ciphertext = apiKey ? encryptApiKey(apiKey) : rows[0]?.api_key_ciphertext;
  if (!ciphertext) throw new HttpError(400, '首次配置时需要填写 API Key');
  const now = new Date();
  await getPool().execute(
    `INSERT INTO learning_model_configs
      (user_id, base_url, model, api_key_ciphertext, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
      base_url = VALUES(base_url), model = VALUES(model),
      api_key_ciphertext = VALUES(api_key_ciphertext), updated_at = VALUES(updated_at)`,
    [userId, baseUrl, model, ciphertext, now, now]
  );
  return getModelConfig(userId);
}

export async function deleteModelConfig(userId) {
  await getPool().execute('DELETE FROM learning_model_configs WHERE user_id = ?', [userId]);
}

export async function getLearningState(userId = null) {
  const visibilityWhere = "(c.visibility = 'shared' OR (? IS NOT NULL AND c.owner_id = ?))";
  const [courseRows] = await getPool().execute(
    `SELECT c.*, u.display_name AS owner_name FROM learning_courses c
     LEFT JOIN learning_users u ON u.id = c.owner_id
     WHERE ${visibilityWhere} ORDER BY c.created_at DESC`,
    [userId, userId]
  );
  const [lessonRows] = await getPool().execute(
    `SELECT l.* FROM learning_lessons l JOIN learning_courses c ON c.id = l.course_id
     WHERE ${visibilityWhere} ORDER BY l.course_id, l.position`,
    [userId, userId]
  );

  let preferenceRows = [];
  let progressRows = [];
  let noteRows = [];
  if (userId) {
    [preferenceRows] = await getPool().execute(
      `SELECT p.* FROM learning_course_preferences p
       JOIN learning_courses c ON c.id = p.course_id
       WHERE p.user_id = ? AND ${visibilityWhere}`,
      [userId, userId, userId]
    );
    [progressRows] = await getPool().execute(
      `SELECT p.course_id, p.lesson_id FROM learning_lesson_progress p
       JOIN learning_courses c ON c.id = p.course_id
       WHERE p.user_id = ? AND ${visibilityWhere}`,
      [userId, userId, userId]
    );
    [noteRows] = await getPool().execute(
      `SELECT n.course_id, n.lesson_id, n.note FROM learning_lesson_notes n
       JOIN learning_courses c ON c.id = n.course_id
       WHERE n.user_id = ? AND ${visibilityWhere}`,
      [userId, userId, userId]
    );
  }

  const courseMap = new Map();
  for (const row of courseRows) {
    courseMap.set(row.id, {
      id: row.id,
      ownerId: row.owner_id || null,
      ownerName: row.owner_name || null,
      visibility: row.visibility,
      title: row.title,
      topic: row.topic,
      category: row.category,
      description: row.description,
      difficulty: row.difficulty,
      accent: row.accent,
      icon: row.icon,
      source: row.source,
      prompt: row.prompt || undefined,
      provenance: parseJson(row.provenance_json, undefined),
      lastLessonId: undefined,
      favorite: false,
      createdAt: isoDate(row.created_at),
      updatedAt: isoDate(row.updated_at),
      completedLessonIds: [],
      notes: {},
      lessons: [],
    });
  }

  for (const row of lessonRows) {
    const course = courseMap.get(row.course_id);
    if (!course) continue;
    course.lessons.push({
      id: row.id,
      title: row.title,
      duration: row.duration,
      type: row.type,
      intro: row.intro,
      example: row.example,
      contentVersion: row.content_version || 1,
      sections: parseJson(row.sections_json, []),
      keyPoints: parseJson(row.key_points_json, []),
      quiz: parseJson(row.quiz_json, {}),
      quizItems: parseJson(row.quiz_items_json, undefined),
      objectives: parseJson(row.objectives_json, undefined),
      citations: parseJson(row.citations_json, undefined),
      media: parseJson(row.media_json, undefined),
      demos: parseJson(row.demos_json, undefined),
      simulation: parseJson(row.simulation_json, undefined),
    });
  }

  for (const row of preferenceRows) {
    const course = courseMap.get(row.course_id);
    if (!course) continue;
    course.favorite = Boolean(row.favorite);
    course.lastLessonId = row.last_lesson_id || undefined;
    if (new Date(row.updated_at) > new Date(course.updatedAt))
      course.updatedAt = isoDate(row.updated_at);
  }
  for (const row of progressRows) {
    courseMap.get(row.course_id)?.completedLessonIds.push(row.lesson_id);
  }
  for (const row of noteRows) {
    const course = courseMap.get(row.course_id);
    if (course) course.notes[row.lesson_id] = row.note;
  }

  return [...courseMap.values()];
}

async function writeCourse(connection, course, ownerId) {
  await connection.execute(
    `INSERT INTO learning_courses
      (id, owner_id, visibility, title, topic, category, description, difficulty, accent, icon, source, prompt, provenance_json, last_lesson_id, favorite, created_at, updated_at)
     VALUES (?, ?, 'private', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
    [
      course.id,
      ownerId,
      course.title,
      course.topic,
      course.category,
      course.description,
      course.difficulty,
      course.accent,
      course.icon,
      course.source,
      course.prompt || null,
      course.provenance ? JSON.stringify(course.provenance) : null,
      new Date(course.createdAt),
      new Date(course.updatedAt),
    ]
  );

  for (const [index, lesson] of course.lessons.entries()) {
    await connection.execute(
      `INSERT INTO learning_lessons
        (id, course_id, position, title, duration, type, intro, example, sections_json, key_points_json, quiz_json, quiz_items_json, objectives_json, citations_json, media_json, demos_json, simulation_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lesson.id,
        course.id,
        index,
        lesson.title,
        lesson.duration,
        lesson.type,
        lesson.intro,
        lesson.example,
        JSON.stringify(lesson.sections),
        JSON.stringify(lesson.keyPoints),
        JSON.stringify(lesson.quiz),
        lesson.quizItems ? JSON.stringify(lesson.quizItems) : null,
        lesson.objectives ? JSON.stringify(lesson.objectives) : null,
        lesson.citations ? JSON.stringify(lesson.citations) : null,
        lesson.media ? JSON.stringify(lesson.media) : null,
        lesson.demos ? JSON.stringify(lesson.demos) : null,
        lesson.simulation ? JSON.stringify(lesson.simulation) : null,
      ]
    );
  }

  await connection.execute(
    `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [ownerId, course.id, course.favorite ? 1 : 0, course.lastLessonId || null, new Date()]
  );

  for (const lessonId of course.completedLessonIds || []) {
    if (!course.lessons.some((lesson) => lesson.id === lessonId)) continue;
    await connection.execute(
      `INSERT INTO learning_lesson_progress (user_id, course_id, lesson_id, completed_at)
       VALUES (?, ?, ?, ?)`,
      [ownerId, course.id, lessonId, new Date(course.updatedAt)]
    );
  }

  for (const [lessonId, note] of Object.entries(course.notes || {})) {
    if (!note || !course.lessons.some((lesson) => lesson.id === lessonId)) continue;
    await connection.execute(
      `INSERT INTO learning_lesson_notes (user_id, course_id, lesson_id, note, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      [ownerId, course.id, lessonId, note, new Date()]
    );
  }
}

export async function importCourses(courses, userId) {
  return transaction(async (connection) => {
    let imported = 0;
    for (const course of courses) {
      if (course.source === 'sample') continue;
      const [existing] = await connection.execute('SELECT id FROM learning_courses WHERE id = ?', [
        course.id,
      ]);
      if (existing.length > 0) continue;
      await writeCourse(connection, course, userId);
      imported += 1;
    }
    return imported;
  });
}

export async function saveCourse(course, userId) {
  try {
    await transaction((connection) => writeCourse(connection, course, userId));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, '课程已存在，请重新生成');
    throw error;
  }
  await logLearningEvent(userId, 'course_created', {
    courseId: course.id,
    source: course.source,
    lessonCount: course.lessons?.length || 0,
  });
}

async function getReadableCourse(courseId, userId) {
  const [rows] = await getPool().execute(
    `SELECT * FROM learning_courses
     WHERE id = ? AND (visibility = 'shared' OR (? IS NOT NULL AND owner_id = ?))`,
    [courseId, userId, userId]
  );
  if (!rows[0]) throw new HttpError(404, '课程不存在或不可见');
  return rows[0];
}

async function getReadableLesson(courseId, lessonId, userId) {
  const [rows] = await getPool().execute(
    `SELECT l.* FROM learning_lessons l JOIN learning_courses c ON c.id = l.course_id
     WHERE c.id = ? AND l.id = ? AND (c.visibility = 'shared' OR (? IS NOT NULL AND c.owner_id = ?))`,
    [courseId, lessonId, userId, userId]
  );
  if (!rows[0]) throw new HttpError(404, '章节不存在或课程不可见');
  return rows[0];
}

export async function updateCourse(courseId, userId, update) {
  const course = await getReadableCourse(courseId, userId);
  const isOwner = course.owner_id === userId;
  const contentColumns = {
    title: 'title',
    topic: 'topic',
    category: 'category',
    description: 'description',
    difficulty: 'difficulty',
  };
  if (
    !isOwner &&
    (Object.keys(contentColumns).some((key) => key in update) || 'visibility' in update)
  ) {
    throw new HttpError(403, '只有课程创建者可以修改或分享课程');
  }

  if (isOwner) {
    const assignments = [];
    const values = [];
    for (const [key, column] of Object.entries(contentColumns)) {
      if (!(key in update)) continue;
      assignments.push(`${column} = ?`);
      values.push(update[key]);
    }
    if ('visibility' in update) {
      assignments.push('visibility = ?');
      values.push(update.visibility);
    }
    if (assignments.length) {
      assignments.push('updated_at = ?');
      values.push(new Date(), courseId);
      await getPool().execute(
        `UPDATE learning_courses SET ${assignments.join(', ')} WHERE id = ? AND owner_id = ?`,
        [...values, userId]
      );
    }
  }

  if ('lastLessonId' in update && update.lastLessonId) {
    await getReadableLesson(courseId, update.lastLessonId, userId);
  }

  if ('favorite' in update || 'lastLessonId' in update) {
    const [rows] = await getPool().execute(
      'SELECT favorite, last_lesson_id FROM learning_course_preferences WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );
    const favorite = 'favorite' in update ? update.favorite : Boolean(rows[0]?.favorite);
    const lastLessonId =
      'lastLessonId' in update ? update.lastLessonId || null : rows[0]?.last_lesson_id || null;
    await getPool().execute(
      `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
       VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE
       favorite = VALUES(favorite), last_lesson_id = VALUES(last_lesson_id), updated_at = VALUES(updated_at)`,
      [userId, courseId, favorite ? 1 : 0, lastLessonId, new Date()]
    );
  }
}

export async function deleteCourse(courseId, userId) {
  const course = await getReadableCourse(courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以删除课程');
  await getPool().execute('DELETE FROM learning_courses WHERE id = ? AND owner_id = ?', [
    courseId,
    userId,
  ]);
}

async function touchPreference(courseId, userId) {
  await getPool().execute(
    `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
     VALUES (?, ?, 0, NULL, ?) ON DUPLICATE KEY UPDATE updated_at = VALUES(updated_at)`,
    [userId, courseId, new Date()]
  );
}

export async function setLessonProgress(courseId, lessonId, completed, userId) {
  await getReadableLesson(courseId, lessonId, userId);
  if (completed) {
    await getPool().execute(
      `INSERT INTO learning_lesson_progress (user_id, course_id, lesson_id, completed_at)
       VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE completed_at = VALUES(completed_at)`,
      [userId, courseId, lessonId, new Date()]
    );
  } else {
    await getPool().execute(
      'DELETE FROM learning_lesson_progress WHERE user_id = ? AND course_id = ? AND lesson_id = ?',
      [userId, courseId, lessonId]
    );
  }
  await logLearningEvent(userId, completed ? 'lesson_completed' : 'lesson_uncompleted', {
    courseId,
    lessonId,
  });
  await touchPreference(courseId, userId);
}

const reviewScheduler = fsrs();

function lessonQuizItems(lessonRow) {
  const items = parseJson(lessonRow.quiz_items_json, null);
  if (Array.isArray(items) && items.length) return items;
  const single = parseJson(lessonRow.quiz_json, null);
  return single && typeof single === 'object' ? [single] : [];
}

async function scheduleReview({ courseId, lessonId, itemIndex, correct, userId }) {
  const [rows] = await getPool().execute(
    `SELECT box, due_at, stability, difficulty, reps, lapses, state, scheduled_days, last_review
     FROM learning_review_items
     WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
    [userId, courseId, lessonId, itemIndex]
  );
  const previous = rows[0];
  const now = new Date();
  const card = previous?.last_review
    ? {
        due: new Date(previous.due_at),
        stability: Number(previous.stability) || 0,
        difficulty: Number(previous.difficulty) || 0,
        elapsed_days: 0,
        scheduled_days: Number(previous.scheduled_days) || 0,
        reps: Number(previous.reps) || 0,
        lapses: Number(previous.lapses) || 0,
        learning_steps: 0,
        state: Number(previous.state) || 0,
        last_review: new Date(previous.last_review),
      }
    : createEmptyCard(now);
  const scheduling = reviewScheduler.repeat(card, now)[correct ? Rating.Good : Rating.Again];
  const next = scheduling.card;
  const previousBox = previous?.box ?? 1;
  const box = correct ? Math.min(previousBox + 1, 5) : 1;
  const dueAt = next.due;
  await getPool().execute(
    `INSERT INTO learning_review_items
      (user_id, course_id, lesson_id, item_index, box, stability, difficulty, reps, lapses,
       state, scheduled_days, last_review, due_at, last_result, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE box = VALUES(box), stability = VALUES(stability),
       difficulty = VALUES(difficulty), reps = VALUES(reps), lapses = VALUES(lapses),
       state = VALUES(state), scheduled_days = VALUES(scheduled_days),
       last_review = VALUES(last_review), due_at = VALUES(due_at),
       last_result = VALUES(last_result), updated_at = VALUES(updated_at)`,
    [
      userId,
      courseId,
      lessonId,
      itemIndex,
      box,
      next.stability,
      next.difficulty,
      next.reps,
      next.lapses,
      next.state,
      next.scheduled_days,
      next.last_review ?? now,
      dueAt,
      correct ? 1 : 0,
      now,
    ]
  );
  return dueAt;
}

export async function recordQuizAttempt(
  { courseId, lessonId, itemIndex, selectedIndex, selectedIndexes, durationMs, source = 'lesson' },
  userId
) {
  const lesson = await getReadableLesson(courseId, lessonId, userId);
  const items = lessonQuizItems(lesson);
  const item = items[itemIndex];
  const picks =
    Array.isArray(selectedIndexes) && selectedIndexes.length
      ? selectedIndexes
      : Number.isInteger(selectedIndex)
        ? [selectedIndex]
        : [];
  if (!item || !Array.isArray(item.options) || !picks.length) {
    throw new HttpError(400, '题目不存在或选项无效');
  }
  if (
    picks.some((index) => !Number.isInteger(index) || index < 0 || index >= item.options.length)
  ) {
    throw new HttpError(400, '选项范围无效');
  }
  const storedSelection = Array.isArray(item.correctOrder)
    ? encodeOrder(picks)
    : picks.length > 1 || Array.isArray(item.correctIndexes)
      ? encodeSelection(picks)
      : picks[0];
  const correct = isAnswerCorrect(item, picks);
  const [countRows] = await getPool().execute(
    `SELECT COUNT(*) AS count FROM learning_quiz_attempts
     WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
    [userId, courseId, lessonId, itemIndex]
  );
  const firstAttempt = Number(countRows[0]?.count || 0) === 0;
  const now = new Date();
  await getPool().execute(
    `INSERT INTO learning_quiz_attempts
      (user_id, course_id, lesson_id, item_index, selected_index, correct, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      courseId,
      lessonId,
      itemIndex,
      storedSelection,
      correct ? 1 : 0,
      Number.isInteger(durationMs) ? durationMs : null,
      now,
    ]
  );
  let dueAt;
  if (firstAttempt || source === 'review') {
    dueAt = await scheduleReview({
      courseId,
      lessonId,
      itemIndex,
      correct,
      userId,
    });
  } else {
    const [reviewRows] = await getPool().execute(
      `SELECT due_at FROM learning_review_items
       WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
      [userId, courseId, lessonId, itemIndex]
    );
    dueAt = reviewRows[0]?.due_at ? new Date(reviewRows[0].due_at) : null;
  }
  await logLearningEvent(userId, 'quiz_attempted', {
    courseId,
    lessonId,
    itemIndex,
    correct,
    firstAttempt,
    durationMs,
    source,
  });
  return {
    correct,
    correctIndex: item.correctIndex,
    explanation: item.explanation || '',
    firstAttempt,
    ...(dueAt ? { dueAt: dueAt.toISOString() } : {}),
  };
}

export async function getDueReviews(userId, limit = 12) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 12, 30));
  const [rows] = await getPool().execute(
    `SELECT r.course_id, r.lesson_id, r.item_index, r.box, r.due_at,
            c.title AS course_title, l.title AS lesson_title,
            l.quiz_json, l.quiz_items_json, l.objectives_json
     FROM learning_review_items r
     JOIN learning_courses c ON c.id = r.course_id
     JOIN learning_lessons l ON l.id = r.lesson_id
     WHERE r.user_id = ? AND r.due_at <= ?
       AND (c.visibility = 'shared' OR c.owner_id = ?)
     ORDER BY r.due_at ASC
     LIMIT ${safeLimit}`,
    [userId, new Date(), userId]
  );
  const items = [];
  for (const row of rows) {
    const quizItems = lessonQuizItems(row);
    const item = quizItems[row.item_index];
    if (!item || !Array.isArray(item.options)) continue;
    items.push({
      courseId: row.course_id,
      courseTitle: row.course_title,
      lessonId: row.lesson_id,
      lessonTitle: row.lesson_title,
      itemIndex: row.item_index,
      question: item.question,
      options: item.options,
      correctIndex: item.correctIndex,
      explanation: item.explanation || '',
      objectiveIndex: Number.isInteger(item.objectiveIndex) ? item.objectiveIndex : 0,
      objectives: parseJson(row.objectives_json, undefined),
      box: row.box,
      reps: Number(row.reps) || 0,
      state: Number(row.state) || 0,
      scheduledDays: Number(row.scheduled_days) || 0,
      dueAt: isoDate(row.due_at),
    });
  }
  return items;
}

const LESSON_VERSION_RETENTION = 20;

async function snapshotLessonVersion(connection, courseId, lessonId, userId) {
  const [rows] = await connection.execute(
    'SELECT * FROM learning_lessons WHERE id = ? AND course_id = ? FOR UPDATE',
    [lessonId, courseId]
  );
  const current = rows[0];
  if (!current) throw new HttpError(404, '章节不存在');
  await connection.execute(
    `INSERT IGNORE INTO learning_lesson_versions
      (course_id, lesson_id, version, title, duration, type, intro, example,
       sections_json, key_points_json, quiz_json, quiz_items_json, objectives_json,
       citations_json, media_json, demos_json, created_by, created_at)
     SELECT course_id, id, content_version, title, duration, type, intro, example,
            sections_json, key_points_json, quiz_json, quiz_items_json, objectives_json,
            citations_json, media_json, demos_json, ?, ?
     FROM learning_lessons WHERE id = ? AND course_id = ?`,
    [userId, new Date(), lessonId, courseId]
  );
  const [versionRows] = await connection.execute(
    `SELECT id FROM learning_lesson_versions
     WHERE lesson_id = ? ORDER BY version DESC LIMIT ${LESSON_VERSION_RETENTION}`,
    [lessonId]
  );
  if (versionRows.length) {
    const ids = versionRows.map((row) => row.id);
    await connection.execute(
      `DELETE FROM learning_lesson_versions
       WHERE lesson_id = ? AND id NOT IN (${ids.map(() => '?').join(',')})`,
      [lessonId, ...ids]
    );
  }
}

export async function updateLessonContent(courseId, lessonId, lesson, userId) {
  const course = await getReadableCourse(courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以重写章节');
  await transaction(async (connection) => {
    await snapshotLessonVersion(connection, courseId, lessonId, userId);
    const [result] = await connection.execute(
      `UPDATE learning_lessons SET
        title = ?, duration = ?, type = ?, intro = ?, example = ?,
        sections_json = ?, key_points_json = ?, quiz_json = ?, quiz_items_json = ?,
        objectives_json = ?, citations_json = ?, media_json = ?, demos_json = ?,
        content_version = content_version + 1
       WHERE id = ? AND course_id = ?`,
      [
        lesson.title,
        lesson.duration,
        lesson.type,
        lesson.intro,
        lesson.example,
        JSON.stringify(lesson.sections),
        JSON.stringify(lesson.keyPoints),
        JSON.stringify(lesson.quiz),
        lesson.quizItems ? JSON.stringify(lesson.quizItems) : null,
        lesson.objectives ? JSON.stringify(lesson.objectives) : null,
        lesson.citations ? JSON.stringify(lesson.citations) : null,
        lesson.media ? JSON.stringify(lesson.media) : null,
        lesson.demos ? JSON.stringify(lesson.demos) : null,
        lessonId,
        courseId,
      ]
    );
    if (!result.affectedRows) throw new HttpError(404, '章节不存在');
    await connection.execute(
      'DELETE FROM learning_lesson_progress WHERE course_id = ? AND lesson_id = ?',
      [courseId, lessonId]
    );
    await connection.execute(
      'DELETE FROM learning_quiz_attempts WHERE course_id = ? AND lesson_id = ?',
      [courseId, lessonId]
    );
    await connection.execute(
      'DELETE FROM learning_review_items WHERE course_id = ? AND lesson_id = ?',
      [courseId, lessonId]
    );
    await connection.execute('UPDATE learning_courses SET updated_at = ? WHERE id = ?', [
      new Date(),
      courseId,
    ]);
  });
  const [rows] = await getPool().execute(
    'SELECT content_version FROM learning_lessons WHERE id = ? AND course_id = ?',
    [lessonId, courseId]
  );
  return rows[0]?.content_version || 1;
}

export async function listLessonVersions(courseId, lessonId, userId) {
  const course = await getReadableCourse(courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以查看版本历史');
  const [rows] = await getPool().execute(
    `SELECT id, version, title, created_at,
            JSON_LENGTH(sections_json) AS section_count,
            JSON_LENGTH(quiz_items_json) AS quiz_count
     FROM learning_lesson_versions
     WHERE course_id = ? AND lesson_id = ?
     ORDER BY version DESC`,
    [courseId, lessonId]
  );
  return rows.map((row) => ({
    id: row.id,
    version: row.version,
    title: row.title,
    createdAt: isoDate(row.created_at),
    sectionCount: row.section_count ?? 0,
    quizCount: row.quiz_count ?? 0,
  }));
}

export async function restoreLessonVersion(courseId, lessonId, version, userId) {
  const course = await getReadableCourse(courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以恢复版本');
  const [rows] = await getPool().execute(
    `SELECT * FROM learning_lesson_versions
     WHERE course_id = ? AND lesson_id = ? AND version = ?`,
    [courseId, lessonId, version]
  );
  const row = rows[0];
  if (!row) throw new HttpError(404, '版本不存在');
  const lesson = {
    title: row.title,
    duration: row.duration,
    type: row.type,
    intro: row.intro,
    example: row.example,
    sections: parseJson(row.sections_json, []),
    keyPoints: parseJson(row.key_points_json, []),
    quiz: parseJson(row.quiz_json, {}),
    quizItems: parseJson(row.quiz_items_json, undefined),
    objectives: parseJson(row.objectives_json, undefined),
    citations: parseJson(row.citations_json, undefined),
    media: parseJson(row.media_json, undefined),
    demos: parseJson(row.demos_json, undefined),
    simulation: parseJson(row.simulation_json, undefined),
  };
  const contentVersion = await updateLessonContent(courseId, lessonId, lesson, userId);
  return { ...lesson, id: lessonId, contentVersion };
}

export async function saveLessonNote(courseId, lessonId, note, userId) {
  await getReadableLesson(courseId, lessonId, userId);
  if (!note) {
    await getPool().execute(
      'DELETE FROM learning_lesson_notes WHERE user_id = ? AND course_id = ? AND lesson_id = ?',
      [userId, courseId, lessonId]
    );
  } else {
    await getPool().execute(
      `INSERT INTO learning_lesson_notes (user_id, course_id, lesson_id, note, updated_at)
       VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE note = VALUES(note), updated_at = VALUES(updated_at)`,
      [userId, courseId, lessonId, note, new Date()]
    );
  }
  await touchPreference(courseId, userId);
}

export async function resetCourseProgress(courseId, firstLessonId, userId) {
  await getReadableCourse(courseId, userId);
  if (firstLessonId) await getReadableLesson(courseId, firstLessonId, userId);
  await transaction(async (connection) => {
    await connection.execute(
      'DELETE FROM learning_lesson_progress WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );
    await connection.execute(
      'DELETE FROM learning_quiz_attempts WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );
    await connection.execute(
      'DELETE FROM learning_review_items WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    );
    await connection.execute(
      `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
       VALUES (?, ?, 0, ?, ?) ON DUPLICATE KEY UPDATE
       last_lesson_id = VALUES(last_lesson_id), updated_at = VALUES(updated_at)`,
      [userId, courseId, firstLessonId || null, new Date()]
    );
  });
}

export async function logLearningEvent(userId, eventType, payload = {}) {
  if (!userId) return;
  try {
    await getPool().execute(
      `INSERT INTO learning_events (user_id, event_type, payload_json, created_at)
       VALUES (?, ?, ?, ?)`,
      [userId, eventType, JSON.stringify(payload), new Date()]
    );
  } catch (error) {
    console.error('Failed to log learning event:', error.message);
  }
}

export async function getLearningAnalytics(userId) {
  const [attemptRows] = await getPool().execute(
    `SELECT COUNT(*) AS total, COALESCE(SUM(correct), 0) AS correct
     FROM learning_quiz_attempts WHERE user_id = ?`,
    [userId]
  );
  const [firstRows] = await getPool().execute(
    `SELECT COUNT(*) AS total, AVG(correct) AS rate
     FROM (
       SELECT correct, ROW_NUMBER() OVER (
         PARTITION BY course_id, lesson_id, item_index ORDER BY created_at, id
       ) AS rn
       FROM learning_quiz_attempts WHERE user_id = ?
     ) AS first_attempts
     WHERE rn = 1`,
    [userId]
  );
  const [dueRows] = await getPool().execute(
    `SELECT COUNT(*) AS total FROM learning_review_items
     WHERE user_id = ? AND due_at <= ?`,
    [userId, new Date()]
  );
  const [progressRows] = await getPool().execute(
    `SELECT COUNT(*) AS total FROM learning_lesson_progress WHERE user_id = ?`,
    [userId]
  );
  const [weekRows] = await getPool().execute(
    `SELECT COUNT(*) AS total FROM learning_quiz_attempts
     WHERE user_id = ? AND created_at >= ?`,
    [userId, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)]
  );
  const [reviewRows] = await getPool().execute(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN last_result IS NOT NULL THEN 1 ELSE 0 END), 0) AS reviewed
       FROM learning_review_items WHERE user_id = ?`,
    [userId]
  );
  const [courseRows] = await getPool().execute(
    `SELECT c.id AS courseId, c.title,
            (SELECT COUNT(*) FROM learning_lessons l WHERE l.course_id = c.id) AS lessons,
            (SELECT COUNT(*) FROM learning_lesson_progress p
              WHERE p.user_id = ? AND p.course_id = c.id) AS completed,
            (SELECT COUNT(*) FROM learning_quiz_attempts a
              WHERE a.user_id = ? AND a.course_id = c.id) AS attempts
       FROM learning_courses c
      WHERE EXISTS (SELECT 1 FROM learning_quiz_attempts a WHERE a.user_id = ? AND a.course_id = c.id)
         OR EXISTS (SELECT 1 FROM learning_lesson_progress p WHERE p.user_id = ? AND p.course_id = c.id)
      ORDER BY attempts DESC, completed DESC`,
    [userId, userId, userId, userId]
  );
  const [courseAccuracyRows] = await getPool().execute(
    `SELECT course_id AS courseId, AVG(correct) AS rate FROM (
       SELECT course_id, correct, ROW_NUMBER() OVER (
         PARTITION BY course_id, lesson_id, item_index ORDER BY created_at, id
       ) AS rn FROM learning_quiz_attempts WHERE user_id = ?
     ) AS t WHERE rn = 1 GROUP BY course_id`,
    [userId]
  );
  const [dailyRows] = await getPool().execute(
    `SELECT DATE(created_at) AS day, COUNT(*) AS total
       FROM learning_quiz_attempts
      WHERE user_id = ? AND created_at >= ?
      GROUP BY DATE(created_at) ORDER BY day`,
    [userId, new Date(Date.now() - 13 * 24 * 60 * 60 * 1000)]
  );
  const accuracyByCourse = new Map(
    courseAccuracyRows.map((row) => [row.courseId, Number(row.rate) || 0])
  );
  const reviewTotal = Number(reviewRows[0]?.total || 0);
  const reviewReviewed = Number(reviewRows[0]?.reviewed || 0);
  return {
    attempts: Number(attemptRows[0]?.total || 0),
    correct: Number(attemptRows[0]?.correct || 0),
    firstAttempts: Number(firstRows[0]?.total || 0),
    firstAttemptAccuracy: Number(firstRows[0]?.rate || 0),
    dueReviews: Number(dueRows[0]?.total || 0),
    completedLessons: Number(progressRows[0]?.total || 0),
    attemptsLast7Days: Number(weekRows[0]?.total || 0),
    reviewTotal,
    reviewReviewed,
    reviewCompletionRate: reviewTotal ? reviewReviewed / reviewTotal : 0,
    perCourse: courseRows.map((row) => ({
      courseId: row.courseId,
      title: row.title,
      lessons: Number(row.lessons) || 0,
      completed: Number(row.completed) || 0,
      attempts: Number(row.attempts) || 0,
      accuracy: accuracyByCourse.get(row.courseId) ?? null,
    })),
    daily: Array.from({ length: 14 }, (_, index) => {
      const date = new Date(Date.now() - (13 - index) * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const row = dailyRows.find((item) => String(item.day).slice(0, 10) === date);
      return { date, count: Number(row?.total) || 0 };
    }),
  };
}

function generationJobFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type || 'generation',
    status: row.status,
    stage: row.stage,
    completed: row.completed,
    total: row.total,
    attempts: Number(row.attempts) || 0,
    cancelRequested: Boolean(row.cancel_requested),
    ...(row.error ? { error: row.error } : {}),
    ...(row.course_json ? { course: parseJson(row.course_json, undefined) } : {}),
    ...(row.result_json ? { result: parseJson(row.result_json, undefined) } : {}),
  };
}

export async function createBackgroundJob({ userId, type, input, stage = 'outline' }) {
  const id = randomUUID();
  const now = new Date();
  await getPool().execute(
    `INSERT INTO learning_generation_jobs
      (id, user_id, type, status, stage, completed, total, input_json, attempts,
       max_attempts, cancel_requested, next_run_at, created_at, updated_at)
     VALUES (?, ?, ?, 'queued', ?, 0, 0, ?, 0, 3, 0, ?, ?, ?)`,
    [id, userId, type, stage, JSON.stringify(input), now, now, now]
  );
  return id;
}

export async function updateGenerationJobRecord(id, patch) {
  const assignments = [];
  const values = [];
  for (const [key, column] of [
    ['status', 'status'],
    ['stage', 'stage'],
    ['completed', 'completed'],
    ['total', 'total'],
  ]) {
    if (key in patch) {
      assignments.push(`${column} = ?`);
      values.push(patch[key]);
    }
  }
  if ('course' in patch) {
    assignments.push('course_json = ?');
    values.push(patch.course ? JSON.stringify(patch.course) : null);
  }
  if ('result' in patch) {
    assignments.push('result_json = ?');
    values.push(patch.result ? JSON.stringify(patch.result) : null);
  }
  if ('error' in patch) {
    assignments.push('error = ?');
    values.push(patch.error || null);
  }
  if (!assignments.length) return;
  assignments.push('updated_at = ?');
  values.push(new Date(), id);
  await getPool().execute(
    `UPDATE learning_generation_jobs SET ${assignments.join(', ')} WHERE id = ?`,
    values
  );
}

export async function getGenerationJobRecord(id, userId) {
  const [rows] = await getPool().execute(
    'SELECT * FROM learning_generation_jobs WHERE id = ? AND user_id = ?',
    [id, userId]
  );
  return generationJobFromRow(rows[0]);
}

export async function claimNextJob(
  workerId,
  leaseMs = 10 * 60 * 1000,
  types = ['generation', 'refinement', 'visual']
) {
  const allowedTypes = types.filter((type) =>
    ['generation', 'refinement', 'visual'].includes(type)
  );
  if (!allowedTypes.length) return null;
  const placeholders = allowedTypes.map(() => '?').join(', ');
  const connection = await getPool().getConnection();
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + leaseMs);
  try {
    await connection.beginTransaction();
    await connection.execute(
      `UPDATE learning_generation_jobs
       SET status = CASE WHEN cancel_requested = 1 THEN 'cancelled' ELSE 'queued' END,
           worker_id = NULL, lease_until = NULL,
           next_run_at = ?, error = 'worker lease expired', updated_at = ?
       WHERE status = 'running' AND (lease_until IS NULL OR lease_until < ?)`,
      [now, now, now]
    );
    const [rows] = await connection.execute(
      `SELECT * FROM learning_generation_jobs
       WHERE status = 'queued' AND cancel_requested = 0 AND input_json IS NOT NULL
         AND type IN (${placeholders})
         AND (next_run_at IS NULL OR next_run_at <= ?)
       ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [...allowedTypes, now]
    );
    const row = rows[0];
    if (!row) {
      await connection.commit();
      return null;
    }
    await connection.execute(
      `UPDATE learning_generation_jobs
       SET status = 'running', worker_id = ?, lease_until = ?, attempts = attempts + 1,
           cancel_requested = 0, error = NULL, heartbeat_at = ?, updated_at = ?
       WHERE id = ?`,
      [workerId, leaseUntil, now, now, row.id]
    );
    await connection.commit();
    return {
      ...generationJobFromRow(row),
      status: 'running',
      workerId,
      attempts: Number(row.attempts) + 1,
      input: parseJson(row.input_json, null),
    };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

export async function heartbeatJob(id, workerId, leaseMs = 10 * 60 * 1000) {
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET lease_until = ?, heartbeat_at = ?, updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    [new Date(Date.now() + leaseMs), new Date(), new Date(), id, workerId]
  );
}

export async function isJobCancelled(id) {
  const [rows] = await getPool().execute(
    'SELECT cancel_requested, status FROM learning_generation_jobs WHERE id = ?',
    [id]
  );
  return Boolean(rows[0]?.cancel_requested) || rows[0]?.status === 'cancelled';
}

export async function completeJob(id, workerId, { course, result, total }) {
  const now = new Date();
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET status = 'completed', stage = 'done', completed = ?, total = ?,
         course_json = ?, result_json = ?, error = NULL, lease_until = NULL,
         worker_id = NULL, heartbeat_at = NULL, updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    [
      total,
      total,
      course ? JSON.stringify(course) : null,
      result ? JSON.stringify(result) : null,
      now,
      id,
      workerId,
    ]
  );
}

export async function failJob(id, workerId, message, { retryable = true } = {}) {
  const now = new Date();
  const [rows] = await getPool().execute(
    `SELECT attempts, max_attempts FROM learning_generation_jobs
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    [id, workerId]
  );
  const row = rows[0];
  if (!row) return;
  const shouldRetry = retryable && Number(row.attempts) < Number(row.max_attempts);
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET status = ?, error = ?, next_run_at = ?, lease_until = NULL, worker_id = NULL,
         heartbeat_at = NULL, updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    [
      shouldRetry ? 'queued' : 'failed',
      String(message).slice(0, 1000),
      shouldRetry ? new Date(now.getTime() + 5000 * Number(row.attempts)) : null,
      now,
      id,
      workerId,
    ]
  );
}

export async function markJobCancelled(id, workerId) {
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET status = 'cancelled', lease_until = NULL, worker_id = NULL, heartbeat_at = NULL,
         updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    [new Date(), id, workerId]
  );
}

export async function cancelBackgroundJob(id, userId) {
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET cancel_requested = 1,
         status = CASE WHEN status = 'queued' THEN 'cancelled' ELSE status END,
         updated_at = ?
     WHERE id = ? AND user_id = ? AND status IN ('queued', 'running')`,
    [new Date(), id, userId]
  );
  return getGenerationJobRecord(id, userId);
}

export async function getUserActivityOverview() {
  const now = new Date();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const [rows] = await getPool().execute(
    `SELECT u.id,
            u.email,
            u.display_name AS displayName,
            u.created_at AS createdAt,
            (SELECT MAX(s.created_at) FROM learning_sessions s WHERE s.user_id = u.id) AS lastSessionAt,
            (SELECT COUNT(*) FROM learning_sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS activeSessions,
            (SELECT MAX(e.created_at) FROM learning_events e WHERE e.user_id = u.id AND e.event_type = 'login') AS lastLoginAt,
            (SELECT MAX(e.created_at) FROM learning_events e WHERE e.user_id = u.id) AS lastActiveAt,
            (SELECT COUNT(*) FROM learning_courses c WHERE c.owner_id = u.id) AS courseCount,
            (SELECT COUNT(*) FROM learning_events e WHERE e.user_id = u.id) AS eventCount
       FROM learning_users u
      ORDER BY COALESCE(lastActiveAt, u.created_at) DESC`,
    [now]
  );
  const [summaryRows] = await getPool().execute(
    `SELECT
       (SELECT COUNT(*) FROM learning_users) AS totalUsers,
       (SELECT COUNT(*) FROM learning_sessions WHERE expires_at > ?) AS onlineSessions,
       (SELECT COUNT(DISTINCT user_id) FROM learning_events WHERE created_at >= ?) AS activeUsers7d,
       (SELECT COUNT(*) FROM learning_events WHERE event_type = 'login' AND created_at >= ?) AS loginsToday`,
    [now, since, new Date(now.getFullYear(), now.getMonth(), now.getDate())]
  );
  const iso = (value) => (value instanceof Date ? value.toISOString() : value || null);
  return {
    summary: summaryRows[0],
    users: rows.map((row) => ({
      ...row,
      createdAt: iso(row.createdAt),
      lastSessionAt: iso(row.lastSessionAt),
      lastLoginAt: iso(row.lastLoginAt),
      lastActiveAt: iso(row.lastActiveAt),
    })),
  };
}

export async function getUserProfile(userId) {
  const [rows] = await getPool().execute(
    'SELECT id, display_name FROM learning_users WHERE id = ?',
    [userId]
  );
  return rows[0] ? { id: rows[0].id, displayName: rows[0].display_name } : null;
}

export async function markInterruptedGenerationJobs() {
  const now = new Date();
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET status = 'queued', worker_id = NULL, lease_until = NULL,
         next_run_at = ?, updated_at = ?
     WHERE status = 'running'`,
    [now, now]
  );
  await getPool().execute('DELETE FROM learning_generation_jobs WHERE created_at < ?', [
    new Date(Date.now() - 24 * 60 * 60 * 1000),
  ]);
}

export async function closeDatabase() {
  if (pool) await pool.end();
}

export async function consumeRateLimit({ bucketKey, windowMs, max, now = new Date() }) {
  const connection = await getPool().getConnection();
  const resetAt = new Date(now.getTime() + windowMs);
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT IGNORE INTO learning_rate_limits (bucket_key, count, window_start, expires_at)
       VALUES (?, 0, ?, ?)`,
      [bucketKey, now, resetAt]
    );
    const [rows] = await connection.execute(
      `SELECT count, expires_at FROM learning_rate_limits
       WHERE bucket_key = ? FOR UPDATE`,
      [bucketKey]
    );
    const row = rows[0];
    if (!row || new Date(row.expires_at) <= now) {
      await connection.execute(
        `UPDATE learning_rate_limits
         SET count = 1, window_start = ?, expires_at = ? WHERE bucket_key = ?`,
        [now, resetAt, bucketKey]
      );
      await connection.commit();
      return { allowed: true, remaining: Math.max(0, max - 1) };
    }
    const count = Number(row.count) + 1;
    if (count > max) {
      await connection.commit();
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((new Date(row.expires_at) - now) / 1000)),
      };
    }
    await connection.execute('UPDATE learning_rate_limits SET count = ? WHERE bucket_key = ?', [
      count,
      bucketKey,
    ]);
    await connection.commit();
    return { allowed: true, remaining: Math.max(0, max - count) };
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

export async function getLearningGraph(userId) {
  const courses = await getLearningState(userId);
  const [attemptRows] = await getPool().execute(
    `SELECT a.course_id, a.lesson_id, COUNT(*) AS attempts, SUM(a.correct) AS correct
     FROM learning_quiz_attempts a
     JOIN (
       SELECT course_id, lesson_id, item_index, MIN(id) AS first_id
       FROM learning_quiz_attempts WHERE user_id = ?
       GROUP BY course_id, lesson_id, item_index
     ) first ON first.first_id = a.id
     WHERE a.user_id = ?
     GROUP BY a.course_id, a.lesson_id`,
    [userId, userId]
  );
  const [reviewRows] = await getPool().execute(
    `SELECT course_id, lesson_id, COUNT(*) AS due
     FROM learning_review_items
     WHERE user_id = ? AND due_at <= ? GROUP BY course_id, lesson_id`,
    [userId, new Date()]
  );
  const attemptMap = new Map(
    attemptRows.map((row) => [
      `${row.course_id}|${row.lesson_id}`,
      { attempts: Number(row.attempts) || 0, correct: Number(row.correct) || 0 },
    ])
  );
  const reviewMap = new Map(
    reviewRows.map((row) => [`${row.course_id}|${row.lesson_id}`, Number(row.due) || 0])
  );
  const graphCourses = courses.map((course) => {
    const completed = new Set(course.completedLessonIds);
    const lessons = course.lessons.map((lesson, index) => {
      const evidence = attemptMap.get(`${course.id}|${lesson.id}`) ?? { attempts: 0, correct: 0 };
      const mastery =
        evidence.attempts > 0
          ? Math.round((evidence.correct / evidence.attempts) * 100)
          : completed.has(lesson.id)
            ? 60
            : 0;
      const status = completed.has(lesson.id)
        ? 'completed'
        : evidence.attempts > 0 || course.lastLessonId === lesson.id
          ? 'in_progress'
          : 'not_started';
      return {
        id: lesson.id,
        title: lesson.title,
        status,
        mastery,
        attempts: evidence.attempts,
        correct: evidence.correct,
        dueReviews: reviewMap.get(`${course.id}|${lesson.id}`) ?? 0,
        prerequisiteId: index > 0 ? course.lessons[index - 1].id : null,
      };
    });
    const done = lessons.filter((lesson) => lesson.status === 'completed').length;
    return {
      id: course.id,
      title: course.title,
      category: course.category,
      progress: lessons.length ? Math.round((done / lessons.length) * 100) : 0,
      lessons,
    };
  });
  const allLessons = graphCourses.flatMap((course) => course.lessons);
  return {
    courses: graphCourses,
    totals: {
      courses: graphCourses.length,
      lessons: allLessons.length,
      completed: allLessons.filter((lesson) => lesson.status === 'completed').length,
      mastered: allLessons.filter((lesson) => lesson.mastery >= 80).length,
      dueReviews: allLessons.reduce((sum, lesson) => sum + lesson.dueReviews, 0),
    },
  };
}

export async function getLearningEffect(userId) {
  const courses = await getLearningState(userId);
  const [placementRows] = await getPool().execute(
    `SELECT payload_json, created_at FROM learning_events
     WHERE user_id = ? AND event_type = 'placement_completed'
     ORDER BY created_at DESC`,
    [userId]
  );
  const [attemptRows] = await getPool().execute(
    `SELECT a.course_id, COUNT(*) AS attempts, AVG(a.correct) AS rate
     FROM learning_quiz_attempts a
     JOIN (
       SELECT course_id, lesson_id, item_index, MIN(id) AS first_id
       FROM learning_quiz_attempts WHERE user_id = ?
       GROUP BY course_id, lesson_id, item_index
     ) first ON first.first_id = a.id
     WHERE a.user_id = ?
     GROUP BY a.course_id`,
    [userId, userId]
  );
  const placementMap = new Map();
  for (const row of placementRows) {
    const payload = parseJson(row.payload_json, {});
    if (!payload?.courseId || placementMap.has(payload.courseId)) continue;
    const score = Number(payload.score) || 0;
    const total = Number(payload.total) || 0;
    placementMap.set(payload.courseId, {
      score,
      total,
      rate: total ? score / total : 0,
      at: isoDate(row.created_at),
    });
  }
  const attemptMap = new Map(
    attemptRows.map((row) => [
      row.course_id,
      { attempts: Number(row.attempts) || 0, accuracy: Number(row.rate) || 0 },
    ])
  );
  return courses
    .map((course) => {
      const placement = placementMap.get(course.id) ?? null;
      const attempt = attemptMap.get(course.id) ?? { attempts: 0, accuracy: 0 };
      return {
        courseId: course.id,
        title: course.title,
        placement,
        attempts: attempt.attempts,
        accuracy: attempt.accuracy,
        delta: placement && attempt.attempts ? attempt.accuracy - placement.rate : null,
      };
    })
    .filter((item) => item.placement || item.attempts > 0)
    .sort((a, b) => (b.placement?.at || '').localeCompare(a.placement?.at || ''));
}

export async function pingDatabase() {
  await getPool().query('SELECT 1');
  return true;
}
