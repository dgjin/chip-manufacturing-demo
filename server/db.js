import { createHash, randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { getSessionMaxAge, hashPassword, verifyPassword } from './auth.js';
import { runMigrations } from './migrations.js';
import { decryptApiKey, encryptApiKey } from './modelConfig.js';

dotenv.config();

const databaseName = process.env.DB_NAME || 'zhixu_learning';
if (!/^[A-Za-z0-9_]+$/.test(databaseName)) throw new Error('DB_NAME contains invalid characters');

const connectionConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  timezone: 'Z',
  charset: 'utf8mb4',
};

let pool;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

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
  const admin = await mysql.createConnection({
    ...connectionConfig,
    user: 'root',
    password: process.env.DB_ROOT_PASSWORD || '',
    multipleStatements: false,
  });
  await admin.query(
    `CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await admin.end();

  pool = mysql.createPool({
    ...connectionConfig,
    database: databaseName,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || process.env.DB_ROOT_PASSWORD || '',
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
  await ensureColumn('learning_lessons', 'content_version', 'INT NOT NULL DEFAULT 1 AFTER position');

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
      status VARCHAR(20) NOT NULL,
      stage VARCHAR(20) NOT NULL,
      completed INT NOT NULL DEFAULT 0,
      total INT NOT NULL DEFAULT 0,
      course_json JSON NULL,
      error TEXT NULL,
      created_at DATETIME(3) NOT NULL,
      updated_at DATETIME(3) NOT NULL,
      INDEX idx_generation_jobs_user (user_id, created_at),
      CONSTRAINT fk_generation_jobs_user FOREIGN KEY (user_id)
        REFERENCES learning_users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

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
        (id, course_id, position, title, duration, type, intro, example, sections_json, key_points_json, quiz_json, quiz_items_json, objectives_json, citations_json, media_json, demos_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

const REVIEW_INTERVAL_DAYS = { 1: 1, 2: 3, 3: 7, 4: 21, 5: 45 };

function lessonQuizItems(lessonRow) {
  const items = parseJson(lessonRow.quiz_items_json, null);
  if (Array.isArray(items) && items.length) return items;
  const single = parseJson(lessonRow.quiz_json, null);
  return single && typeof single === 'object' ? [single] : [];
}

async function scheduleReview({ courseId, lessonId, itemIndex, correct, userId }) {
  const [rows] = await getPool().execute(
    'SELECT box FROM learning_review_items WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?',
    [userId, courseId, lessonId, itemIndex]
  );
  const previousBox = rows[0]?.box ?? 1;
  const box = correct ? Math.min(previousBox + 1, 5) : 1;
  const intervalDays = REVIEW_INTERVAL_DAYS[box] || 1;
  const dueAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);
  const now = new Date();
  await getPool().execute(
    `INSERT INTO learning_review_items
      (user_id, course_id, lesson_id, item_index, box, due_at, last_result, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE box = VALUES(box), due_at = VALUES(due_at),
       last_result = VALUES(last_result), updated_at = VALUES(updated_at)`,
    [userId, courseId, lessonId, itemIndex, box, dueAt, correct ? 1 : 0, now]
  );
  return dueAt;
}

export async function recordQuizAttempt(
  { courseId, lessonId, itemIndex, selectedIndex, durationMs, source = 'lesson' },
  userId
) {
  const lesson = await getReadableLesson(courseId, lessonId, userId);
  const items = lessonQuizItems(lesson);
  const item = items[itemIndex];
  if (!item || !Array.isArray(item.options) || !Number.isInteger(selectedIndex)) {
    throw new HttpError(400, '题目不存在或选项无效');
  }
  if (selectedIndex < 0 || selectedIndex >= item.options.length) {
    throw new HttpError(400, '选项范围无效');
  }
  const correct = selectedIndex === item.correctIndex;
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
      selectedIndex,
      correct ? 1 : 0,
      Number.isInteger(durationMs) ? durationMs : null,
      now,
    ]
  );
  const dueAt = await scheduleReview({
    courseId,
    lessonId,
    itemIndex,
    correct,
    userId,
  });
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
    dueAt: dueAt.toISOString(),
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
  return {
    attempts: Number(attemptRows[0]?.total || 0),
    correct: Number(attemptRows[0]?.correct || 0),
    firstAttempts: Number(firstRows[0]?.total || 0),
    firstAttemptAccuracy: Number(firstRows[0]?.rate || 0),
    dueReviews: Number(dueRows[0]?.total || 0),
    completedLessons: Number(progressRows[0]?.total || 0),
    attemptsLast7Days: Number(weekRows[0]?.total || 0),
  };
}

function generationJobFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    stage: row.stage,
    completed: row.completed,
    total: row.total,
    ...(row.error ? { error: row.error } : {}),
    ...(row.course_json ? { course: parseJson(row.course_json, undefined) } : {}),
  };
}

export async function createGenerationJobRecord({ id, userId }) {
  const now = new Date();
  await getPool().execute(
    `INSERT INTO learning_generation_jobs
      (id, user_id, status, stage, completed, total, created_at, updated_at)
     VALUES (?, ?, 'queued', 'outline', 0, 0, ?, ?)`,
    [id, userId, now, now]
  );
}

export async function updateGenerationJobRecord(id, patch) {
  const assignments = [];
  const values = [];
  if (patch.status) {
    assignments.push('status = ?');
    values.push(patch.status);
  }
  if (patch.stage) {
    assignments.push('stage = ?');
    values.push(patch.stage);
  }
  if (Number.isInteger(patch.completed)) {
    assignments.push('completed = ?');
    values.push(patch.completed);
  }
  if (Number.isInteger(patch.total)) {
    assignments.push('total = ?');
    values.push(patch.total);
  }
  if ('course' in patch) {
    assignments.push('course_json = ?');
    values.push(patch.course ? JSON.stringify(patch.course) : null);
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

export async function markInterruptedGenerationJobs() {
  const now = new Date();
  await getPool().execute(
    `UPDATE learning_generation_jobs
     SET status = 'failed', error = ?, updated_at = ?
     WHERE status IN ('queued', 'running')`,
    ['服务重启，生成中断，请重新生成', now]
  );
  await getPool().execute(
    'DELETE FROM learning_generation_jobs WHERE created_at < ?',
    [new Date(Date.now() - 24 * 60 * 60 * 1000)]
  );
}

export async function closeDatabase() {
  if (pool) await pool.end();
}
