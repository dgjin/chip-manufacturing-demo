// D1 数据层：与 server/db.js 的导出保持同名同形，供 Worker 路由直接复用。
import { createHash, randomUUID } from 'node:crypto';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import { HttpError } from '../../server/errors.js';
import { encodeOrder, encodeSelection, isAnswerCorrect } from '../../server/quizGrading.js';
import { getSessionMaxAge, hashPassword, verifyPassword } from '../../server/auth.js';
import { decryptApiKey, encryptApiKey } from './secrets.js';

const reviewScheduler = fsrs();
const LESSON_VERSION_RETENTION = 20;

export function now() {
  return new Date().toISOString();
}

export function isoDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  const parsed = new Date(text.includes('T') || text.endsWith('Z') ? text : `${text}Z`);
  return Number.isNaN(parsed.getTime()) ? text : parsed.toISOString();
}

export function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser(row) {
  return { id: row.id, email: row.email, displayName: row.display_name };
}

async function all(db, sql, ...bindings) {
  const { results } = await db
    .prepare(sql)
    .bind(...bindings)
    .all();
  return results ?? [];
}

async function first(db, sql, ...bindings) {
  return (
    (await db
      .prepare(sql)
      .bind(...bindings)
      .first()) ?? null
  );
}

async function run(db, sql, ...bindings) {
  return db
    .prepare(sql)
    .bind(...bindings)
    .run();
}

export async function pingDatabase(db) {
  await first(db, 'SELECT 1 AS ok');
  return true;
}

// ---------- 用户与会话 ----------

export async function registerUser(db, { email, displayName, password }) {
  const passwordHash = await hashPassword(password);
  const id = randomUUID();
  const at = now();
  try {
    await run(
      db,
      `INSERT INTO learning_users (id, email, display_name, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      email,
      displayName,
      passwordHash,
      at,
      at
    );
  } catch (error) {
    if (/UNIQUE/i.test(error.message)) throw new HttpError(409, '该邮箱已注册，请直接登录');
    throw error;
  }
  return { id, email, displayName };
}

export async function loginUser(db, email, password) {
  const row = await first(db, 'SELECT * FROM learning_users WHERE email = ?', email);
  if (!row) return null;
  const valid = await verifyPassword(password, row.password_hash);
  return valid ? publicUser(row) : null;
}

export async function getUserActivityOverview(db) {
  const nowIso = now();
  const sinceIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const rows = await all(
    db,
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
    nowIso
  );
  const summary = await first(
    db,
    `SELECT
       (SELECT COUNT(*) FROM learning_users) AS totalUsers,
       (SELECT COUNT(*) FROM learning_sessions WHERE expires_at > ?) AS onlineSessions,
       (SELECT COUNT(DISTINCT user_id) FROM learning_events WHERE created_at >= ?) AS activeUsers7d,
       (SELECT COUNT(*) FROM learning_events WHERE event_type = 'login' AND created_at >= ?) AS loginsToday`,
    nowIso,
    sinceIso,
    nowIso.slice(0, 10)
  );
  return { summary, users: rows };
}

export async function updateUserProfile(db, userId, displayName) {
  await run(
    db,
    'UPDATE learning_users SET display_name = ?, updated_at = ? WHERE id = ?',
    displayName,
    now(),
    userId
  );
  const row = await first(
    db,
    'SELECT id, email, display_name FROM learning_users WHERE id = ?',
    userId
  );
  return row ? publicUser(row) : null;
}

export async function verifyUserPassword(db, userId, password) {
  const row = await first(db, 'SELECT password_hash FROM learning_users WHERE id = ?', userId);
  if (!row) return false;
  return verifyPassword(password, row.password_hash);
}

export async function updateUserPassword(db, userId, password) {
  const hash = await hashPassword(password);
  await run(
    db,
    'UPDATE learning_users SET password_hash = ?, updated_at = ? WHERE id = ?',
    hash,
    now(),
    userId
  );
}

export async function createSession(db, userId, token) {
  const at = now();
  const expiresAt = new Date(Date.now() + getSessionMaxAge() * 1000).toISOString();
  await run(
    db,
    'INSERT INTO learning_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    tokenHash(token),
    userId,
    expiresAt,
    at
  );
}

export async function getUserBySession(db, token) {
  if (!token) return null;
  const hash = tokenHash(token);
  const row = await first(
    db,
    `SELECT u.id, u.email, u.display_name, s.expires_at
     FROM learning_sessions s JOIN learning_users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    hash
  );
  if (!row) return null;
  if (new Date(isoDate(row.expires_at)).getTime() <= Date.now()) {
    await run(db, 'DELETE FROM learning_sessions WHERE token_hash = ?', hash);
    return null;
  }
  return publicUser(row);
}

export async function deleteOtherSessions(db, userId, token) {
  if (!userId) return;
  await run(
    db,
    'DELETE FROM learning_sessions WHERE user_id = ? AND token_hash <> ?',
    userId,
    tokenHash(token || '')
  );
}

export async function deleteSession(db, token) {
  if (!token) return;
  await run(db, 'DELETE FROM learning_sessions WHERE token_hash = ?', tokenHash(token));
}

// ---------- 模型配置 ----------

function publicModelConfig(row) {
  return {
    baseUrl: row.base_url,
    model: row.model,
    hasApiKey: Boolean(row.api_key_ciphertext),
    updatedAt: isoDate(row.updated_at),
  };
}

export async function getModelConfig(db, userId) {
  const row = await first(db, 'SELECT * FROM learning_model_configs WHERE user_id = ?', userId);
  return row ? publicModelConfig(row) : null;
}

export async function getModelCredentials(db, userId, secret) {
  const row = await first(db, 'SELECT * FROM learning_model_configs WHERE user_id = ?', userId);
  if (!row) throw new HttpError(400, '请先配置你的大模型后再生成课程');
  try {
    return {
      baseUrl: row.base_url,
      model: row.model,
      apiKey: decryptApiKey(row.api_key_ciphertext, secret),
    };
  } catch {
    throw new HttpError(400, '已保存的模型密钥无法使用，请重新输入 API Key');
  }
}

export async function saveModelConfig(db, userId, { baseUrl, model, apiKey }, secret) {
  const existing = await first(
    db,
    'SELECT api_key_ciphertext FROM learning_model_configs WHERE user_id = ?',
    userId
  );
  const ciphertext = apiKey ? encryptApiKey(apiKey, secret) : existing?.api_key_ciphertext;
  if (!ciphertext) throw new HttpError(400, '首次配置时需要填写 API Key');
  const at = now();
  await run(
    db,
    `INSERT INTO learning_model_configs (user_id, base_url, model, api_key_ciphertext, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET
       base_url = excluded.base_url,
       model = excluded.model,
       api_key_ciphertext = excluded.api_key_ciphertext,
       updated_at = excluded.updated_at`,
    userId,
    baseUrl,
    model,
    ciphertext,
    at,
    at
  );
  return getModelConfig(db, userId);
}

export async function deleteModelConfig(db, userId) {
  await run(db, 'DELETE FROM learning_model_configs WHERE user_id = ?', userId);
}

// ---------- 学习状态 ----------

const COURSE_VISIBILITY = "(c.visibility = 'shared' OR (? IS NOT NULL AND c.owner_id = ?))";

export async function getLearningState(db, userId = null) {
  const courseRows = await all(
    db,
    `SELECT c.*, u.display_name AS owner_name FROM learning_courses c
     LEFT JOIN learning_users u ON u.id = c.owner_id
     WHERE ${COURSE_VISIBILITY} ORDER BY c.created_at DESC`,
    userId,
    userId
  );
  const lessonRows = await all(
    db,
    `SELECT l.* FROM learning_lessons l JOIN learning_courses c ON c.id = l.course_id
     WHERE ${COURSE_VISIBILITY} ORDER BY l.course_id, l.position`,
    userId,
    userId
  );

  let preferenceRows = [];
  let progressRows = [];
  let noteRows = [];
  if (userId) {
    preferenceRows = await all(
      db,
      `SELECT p.* FROM learning_course_preferences p
       JOIN learning_courses c ON c.id = p.course_id
       WHERE p.user_id = ? AND ${COURSE_VISIBILITY}`,
      userId,
      userId,
      userId
    );
    progressRows = await all(
      db,
      `SELECT p.course_id, p.lesson_id FROM learning_lesson_progress p
       JOIN learning_courses c ON c.id = p.course_id
       WHERE p.user_id = ? AND ${COURSE_VISIBILITY}`,
      userId,
      userId,
      userId
    );
    noteRows = await all(
      db,
      `SELECT n.course_id, n.lesson_id, n.note FROM learning_lesson_notes n
       JOIN learning_courses c ON c.id = n.course_id
       WHERE n.user_id = ? AND ${COURSE_VISIBILITY}`,
      userId,
      userId,
      userId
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
    if (new Date(isoDate(row.updated_at)) > new Date(course.updatedAt)) {
      course.updatedAt = isoDate(row.updated_at);
    }
  }
  for (const row of progressRows)
    courseMap.get(row.course_id)?.completedLessonIds.push(row.lesson_id);
  for (const row of noteRows) {
    const course = courseMap.get(row.course_id);
    if (course) course.notes[row.lesson_id] = row.note;
  }
  return [...courseMap.values()];
}

// ---------- 课程写入 ----------

function courseStatements(db, course, ownerId) {
  const at = now();
  const statements = [
    db
      .prepare(
        `INSERT INTO learning_courses
          (id, owner_id, visibility, title, topic, category, description, difficulty, accent, icon,
           source, prompt, provenance_json, last_lesson_id, favorite, created_at, updated_at)
         VALUES (?, ?, 'private', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`
      )
      .bind(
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
        isoDate(course.createdAt) || at,
        isoDate(course.updatedAt) || at
      ),
  ];

  course.lessons.forEach((lesson, index) => {
    statements.push(
      db
        .prepare(
          `INSERT INTO learning_lessons
            (id, course_id, position, title, duration, type, intro, example, sections_json,
             key_points_json, quiz_json, quiz_items_json, objectives_json, citations_json,
             media_json, demos_json, simulation_json, content_version)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .bind(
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
          lesson.simulation ? JSON.stringify(lesson.simulation) : null
        )
    );
  });

  statements.push(
    db
      .prepare(
        `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(ownerId, course.id, course.favorite ? 1 : 0, course.lastLessonId || null, at)
  );

  const lessonIds = new Set(course.lessons.map((lesson) => lesson.id));
  for (const lessonId of course.completedLessonIds || []) {
    if (!lessonIds.has(lessonId)) continue;
    statements.push(
      db
        .prepare(
          `INSERT INTO learning_lesson_progress (user_id, course_id, lesson_id, completed_at)
           VALUES (?, ?, ?, ?)`
        )
        .bind(ownerId, course.id, lessonId, isoDate(course.updatedAt) || at)
    );
  }
  for (const [lessonId, note] of Object.entries(course.notes || {})) {
    if (!note || !lessonIds.has(lessonId)) continue;
    statements.push(
      db
        .prepare(
          `INSERT INTO learning_lesson_notes (user_id, course_id, lesson_id, note, updated_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(ownerId, course.id, lessonId, note, at)
    );
  }
  return statements;
}

export async function importCourses(db, courses, userId) {
  let imported = 0;
  for (const course of courses) {
    if (course.source === 'sample') continue;
    const existing = await first(db, 'SELECT id FROM learning_courses WHERE id = ?', course.id);
    if (existing) continue;
    await db.batch(courseStatements(db, course, userId));
    imported += 1;
  }
  return imported;
}

export async function saveCourse(db, course, userId) {
  try {
    await db.batch(courseStatements(db, course, userId));
  } catch (error) {
    if (/UNIQUE/i.test(error.message)) throw new HttpError(409, '课程已存在，请重新生成');
    throw error;
  }
  await logLearningEvent(db, userId, 'course_created', {
    courseId: course.id,
    source: course.source,
    lessonCount: course.lessons?.length || 0,
  });
}

async function getReadableCourse(db, courseId, userId) {
  const row = await first(
    db,
    `SELECT * FROM learning_courses
     WHERE id = ? AND (visibility = 'shared' OR (? IS NOT NULL AND owner_id = ?))`,
    courseId,
    userId,
    userId
  );
  if (!row) throw new HttpError(404, '课程不存在或不可见');
  return row;
}

async function getReadableLesson(db, courseId, lessonId, userId) {
  const row = await first(
    db,
    `SELECT l.* FROM learning_lessons l JOIN learning_courses c ON c.id = l.course_id
     WHERE c.id = ? AND l.id = ? AND (c.visibility = 'shared' OR (? IS NOT NULL AND c.owner_id = ?))`,
    courseId,
    lessonId,
    userId,
    userId
  );
  if (!row) throw new HttpError(404, '章节不存在或课程不可见');
  return row;
}

export async function updateCourse(db, courseId, userId, update) {
  const course = await getReadableCourse(db, courseId, userId);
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
      values.push(now(), courseId, userId);
      await run(
        db,
        `UPDATE learning_courses SET ${assignments.join(', ')} WHERE id = ? AND owner_id = ?`,
        ...values
      );
    }
  }

  if ('lastLessonId' in update && update.lastLessonId) {
    await getReadableLesson(db, courseId, update.lastLessonId, userId);
  }

  if ('favorite' in update || 'lastLessonId' in update) {
    const row = await first(
      db,
      'SELECT favorite, last_lesson_id FROM learning_course_preferences WHERE user_id = ? AND course_id = ?',
      userId,
      courseId
    );
    const favorite = 'favorite' in update ? update.favorite : Boolean(row?.favorite);
    const lastLessonId =
      'lastLessonId' in update ? update.lastLessonId || null : row?.last_lesson_id || null;
    await run(
      db,
      `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, course_id) DO UPDATE SET
         favorite = excluded.favorite,
         last_lesson_id = excluded.last_lesson_id,
         updated_at = excluded.updated_at`,
      userId,
      courseId,
      favorite ? 1 : 0,
      lastLessonId,
      now()
    );
  }
}

export async function deleteCourse(db, courseId, userId) {
  const course = await getReadableCourse(db, courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以删除课程');
  await run(db, 'DELETE FROM learning_courses WHERE id = ? AND owner_id = ?', courseId, userId);
}

async function touchPreference(db, courseId, userId) {
  await run(
    db,
    `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
     VALUES (?, ?, 0, NULL, ?)
     ON CONFLICT (user_id, course_id) DO UPDATE SET updated_at = excluded.updated_at`,
    userId,
    courseId,
    now()
  );
}

export async function setLessonProgress(db, courseId, lessonId, completed, userId) {
  await getReadableLesson(db, courseId, lessonId, userId);
  if (completed) {
    await run(
      db,
      `INSERT INTO learning_lesson_progress (user_id, course_id, lesson_id, completed_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, course_id, lesson_id) DO UPDATE SET completed_at = excluded.completed_at`,
      userId,
      courseId,
      lessonId,
      now()
    );
  } else {
    await run(
      db,
      'DELETE FROM learning_lesson_progress WHERE user_id = ? AND course_id = ? AND lesson_id = ?',
      userId,
      courseId,
      lessonId
    );
  }
  await logLearningEvent(db, userId, completed ? 'lesson_completed' : 'lesson_uncompleted', {
    courseId,
    lessonId,
  });
  await touchPreference(db, courseId, userId);
}

function lessonQuizItems(lessonRow) {
  const items = parseJson(lessonRow.quiz_items_json, null);
  if (Array.isArray(items) && items.length) return items;
  const single = parseJson(lessonRow.quiz_json, null);
  return single && typeof single === 'object' ? [single] : [];
}

async function scheduleReview(db, { courseId, lessonId, itemIndex, correct, userId }) {
  const previous = await first(
    db,
    `SELECT box, due_at, stability, difficulty, reps, lapses, state, scheduled_days, last_review
     FROM learning_review_items
     WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
    userId,
    courseId,
    lessonId,
    itemIndex
  );
  const at = new Date();
  const card = previous?.last_review
    ? {
        due: new Date(isoDate(previous.due_at)),
        stability: Number(previous.stability) || 0,
        difficulty: Number(previous.difficulty) || 0,
        elapsed_days: 0,
        scheduled_days: Number(previous.scheduled_days) || 0,
        reps: Number(previous.reps) || 0,
        lapses: Number(previous.lapses) || 0,
        learning_steps: 0,
        state: Number(previous.state) || 0,
        last_review: new Date(isoDate(previous.last_review)),
      }
    : createEmptyCard(at);
  const scheduling = reviewScheduler.repeat(card, at)[correct ? Rating.Good : Rating.Again];
  const next = scheduling.card;
  const previousBox = previous?.box ?? 1;
  const box = correct ? Math.min(previousBox + 1, 5) : 1;
  await run(
    db,
    `INSERT INTO learning_review_items
      (user_id, course_id, lesson_id, item_index, box, stability, difficulty, reps, lapses,
       state, scheduled_days, last_review, due_at, last_result, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, course_id, lesson_id, item_index) DO UPDATE SET
       box = excluded.box, stability = excluded.stability, difficulty = excluded.difficulty,
       reps = excluded.reps, lapses = excluded.lapses, state = excluded.state,
       scheduled_days = excluded.scheduled_days, last_review = excluded.last_review,
       due_at = excluded.due_at, last_result = excluded.last_result,
       updated_at = excluded.updated_at`,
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
    isoDate(next.last_review ?? at),
    isoDate(next.due),
    correct ? 1 : 0,
    now()
  );
  return next.due;
}

export async function recordQuizAttempt(
  db,
  { courseId, lessonId, itemIndex, selectedIndex, selectedIndexes, durationMs, source = 'lesson' },
  userId
) {
  const lesson = await getReadableLesson(db, courseId, lessonId, userId);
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
  const countRow = await first(
    db,
    `SELECT COUNT(*) AS count FROM learning_quiz_attempts
     WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
    userId,
    courseId,
    lessonId,
    itemIndex
  );
  const firstAttempt = Number(countRow?.count || 0) === 0;
  await run(
    db,
    `INSERT INTO learning_quiz_attempts
      (user_id, course_id, lesson_id, item_index, selected_index, correct, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    userId,
    courseId,
    lessonId,
    itemIndex,
    storedSelection,
    correct ? 1 : 0,
    Number.isInteger(durationMs) ? durationMs : null,
    now()
  );
  let dueAt;
  if (firstAttempt || source === 'review') {
    dueAt = await scheduleReview(db, { courseId, lessonId, itemIndex, correct, userId });
  } else {
    const reviewRow = await first(
      db,
      `SELECT due_at FROM learning_review_items
       WHERE user_id = ? AND course_id = ? AND lesson_id = ? AND item_index = ?`,
      userId,
      courseId,
      lessonId,
      itemIndex
    );
    dueAt = reviewRow?.due_at ? new Date(isoDate(reviewRow.due_at)) : null;
  }
  await logLearningEvent(db, userId, 'quiz_attempted', {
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
    ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
  };
}

export async function getDueReviews(db, userId, limit = 12) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 12, 30));
  const rows = await all(
    db,
    `SELECT r.course_id, r.lesson_id, r.item_index, r.box, r.due_at, r.reps, r.state,
            r.scheduled_days, c.title AS course_title, l.title AS lesson_title,
            l.quiz_json, l.quiz_items_json, l.objectives_json
     FROM learning_review_items r
     JOIN learning_courses c ON c.id = r.course_id
     JOIN learning_lessons l ON l.id = r.lesson_id
     WHERE r.user_id = ? AND r.due_at <= ?
       AND (c.visibility = 'shared' OR c.owner_id = ?)
     ORDER BY r.due_at ASC
     LIMIT ${safeLimit}`,
    userId,
    now(),
    userId
  );
  const items = [];
  for (const row of rows) {
    const item = lessonQuizItems(row)[row.item_index];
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

// ---------- 章节版本 ----------

async function snapshotLessonVersion(db, courseId, lessonId, userId) {
  const current = await first(
    db,
    'SELECT * FROM learning_lessons WHERE id = ? AND course_id = ?',
    lessonId,
    courseId
  );
  if (!current) throw new HttpError(404, '章节不存在');
  await run(
    db,
    `INSERT OR IGNORE INTO learning_lesson_versions
      (course_id, lesson_id, version, title, duration, type, intro, example, sections_json,
       key_points_json, quiz_json, quiz_items_json, objectives_json, citations_json, media_json,
       demos_json, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    courseId,
    lessonId,
    current.content_version,
    current.title,
    current.duration,
    current.type,
    current.intro,
    current.example,
    current.sections_json,
    current.key_points_json,
    current.quiz_json,
    current.quiz_items_json,
    current.objectives_json,
    current.citations_json,
    current.media_json,
    current.demos_json,
    userId,
    now()
  );
  const versions = await all(
    db,
    `SELECT id FROM learning_lesson_versions
     WHERE lesson_id = ? ORDER BY version DESC LIMIT ${LESSON_VERSION_RETENTION}`,
    lessonId
  );
  if (versions.length) {
    const ids = versions.map((row) => row.id);
    await run(
      db,
      `DELETE FROM learning_lesson_versions
       WHERE lesson_id = ? AND id NOT IN (${ids.map(() => '?').join(',')})`,
      lessonId,
      ...ids
    );
  }
}

export async function updateLessonContent(db, courseId, lessonId, lesson, userId) {
  const course = await getReadableCourse(db, courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以重写章节');
  await snapshotLessonVersion(db, courseId, lessonId, userId);
  await db.batch([
    db
      .prepare(
        `UPDATE learning_lessons SET
          title = ?, duration = ?, type = ?, intro = ?, example = ?,
          sections_json = ?, key_points_json = ?, quiz_json = ?, quiz_items_json = ?,
          objectives_json = ?, citations_json = ?, media_json = ?, demos_json = ?,
          content_version = content_version + 1
         WHERE id = ? AND course_id = ?`
      )
      .bind(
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
        courseId
      ),
    db
      .prepare('DELETE FROM learning_lesson_progress WHERE course_id = ? AND lesson_id = ?')
      .bind(courseId, lessonId),
    db
      .prepare('DELETE FROM learning_quiz_attempts WHERE course_id = ? AND lesson_id = ?')
      .bind(courseId, lessonId),
    db
      .prepare('DELETE FROM learning_review_items WHERE course_id = ? AND lesson_id = ?')
      .bind(courseId, lessonId),
    db.prepare('UPDATE learning_courses SET updated_at = ? WHERE id = ?').bind(now(), courseId),
  ]);
  const row = await first(
    db,
    'SELECT content_version FROM learning_lessons WHERE id = ? AND course_id = ?',
    lessonId,
    courseId
  );
  return row?.content_version || 1;
}

export async function listLessonVersions(db, courseId, lessonId, userId) {
  const course = await getReadableCourse(db, courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以查看版本历史');
  const rows = await all(
    db,
    `SELECT id, version, title, created_at,
            json_array_length(sections_json) AS section_count,
            CASE WHEN quiz_items_json IS NULL THEN 0 ELSE json_array_length(quiz_items_json) END AS quiz_count
     FROM learning_lesson_versions
     WHERE course_id = ? AND lesson_id = ?
     ORDER BY version DESC`,
    courseId,
    lessonId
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

export async function restoreLessonVersion(db, courseId, lessonId, version, userId) {
  const course = await getReadableCourse(db, courseId, userId);
  if (course.owner_id !== userId) throw new HttpError(403, '只有课程创建者可以恢复版本');
  const row = await first(
    db,
    `SELECT * FROM learning_lesson_versions
     WHERE course_id = ? AND lesson_id = ? AND version = ?`,
    courseId,
    lessonId,
    version
  );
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
  const contentVersion = await updateLessonContent(db, courseId, lessonId, lesson, userId);
  return { ...lesson, id: lessonId, contentVersion };
}

export async function saveLessonNote(db, courseId, lessonId, note, userId) {
  await getReadableLesson(db, courseId, lessonId, userId);
  if (!note) {
    await run(
      db,
      'DELETE FROM learning_lesson_notes WHERE user_id = ? AND course_id = ? AND lesson_id = ?',
      userId,
      courseId,
      lessonId
    );
  } else {
    await run(
      db,
      `INSERT INTO learning_lesson_notes (user_id, course_id, lesson_id, note, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, course_id, lesson_id) DO UPDATE SET
         note = excluded.note, updated_at = excluded.updated_at`,
      userId,
      courseId,
      lessonId,
      note,
      now()
    );
  }
  await touchPreference(db, courseId, userId);
}

export async function resetCourseProgress(db, courseId, firstLessonId, userId) {
  await getReadableCourse(db, courseId, userId);
  if (firstLessonId) await getReadableLesson(db, courseId, firstLessonId, userId);
  await db.batch([
    db
      .prepare('DELETE FROM learning_lesson_progress WHERE user_id = ? AND course_id = ?')
      .bind(userId, courseId),
    db
      .prepare('DELETE FROM learning_quiz_attempts WHERE user_id = ? AND course_id = ?')
      .bind(userId, courseId),
    db
      .prepare('DELETE FROM learning_review_items WHERE user_id = ? AND course_id = ?')
      .bind(userId, courseId),
    db
      .prepare(
        `INSERT INTO learning_course_preferences (user_id, course_id, favorite, last_lesson_id, updated_at)
         VALUES (?, ?, 0, ?, ?)
         ON CONFLICT (user_id, course_id) DO UPDATE SET
           last_lesson_id = excluded.last_lesson_id, updated_at = excluded.updated_at`
      )
      .bind(userId, courseId, firstLessonId || null, now()),
  ]);
}

// ---------- 事件与统计 ----------

export async function logLearningEvent(db, userId, eventType, payload = {}) {
  if (!userId) return;
  try {
    await run(
      db,
      `INSERT INTO learning_events (user_id, event_type, payload_json, created_at)
       VALUES (?, ?, ?, ?)`,
      userId,
      eventType,
      JSON.stringify(payload),
      now()
    );
  } catch (error) {
    console.error('Failed to log learning event:', error.message);
  }
}

export async function getLearningAnalytics(db, userId) {
  const attempts = await first(
    db,
    `SELECT COUNT(*) AS total, COALESCE(SUM(correct), 0) AS correct
     FROM learning_quiz_attempts WHERE user_id = ?`,
    userId
  );
  const firstAttempts = await first(
    db,
    `SELECT COUNT(*) AS total, AVG(correct) AS rate FROM (
       SELECT correct, ROW_NUMBER() OVER (
         PARTITION BY course_id, lesson_id, item_index ORDER BY created_at, id
       ) AS rn FROM learning_quiz_attempts WHERE user_id = ?
     ) WHERE rn = 1`,
    userId
  );
  const due = await first(
    db,
    'SELECT COUNT(*) AS total FROM learning_review_items WHERE user_id = ? AND due_at <= ?',
    userId,
    now()
  );
  const progress = await first(
    db,
    'SELECT COUNT(*) AS total FROM learning_lesson_progress WHERE user_id = ?',
    userId
  );
  const week = await first(
    db,
    'SELECT COUNT(*) AS total FROM learning_quiz_attempts WHERE user_id = ? AND created_at >= ?',
    userId,
    new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  );
  const review = await first(
    db,
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN last_result IS NOT NULL THEN 1 ELSE 0 END), 0) AS reviewed
       FROM learning_review_items WHERE user_id = ?`,
    userId
  );
  const courseRows = await all(
    db,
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
    userId,
    userId,
    userId,
    userId
  );
  const accuracyRows = await all(
    db,
    `SELECT course_id AS courseId, AVG(correct) AS rate FROM (
       SELECT course_id, correct, ROW_NUMBER() OVER (
         PARTITION BY course_id, lesson_id, item_index ORDER BY created_at, id
       ) AS rn FROM learning_quiz_attempts WHERE user_id = ?
     ) WHERE rn = 1 GROUP BY course_id`,
    userId
  );
  const dailyRows = await all(
    db,
    `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS total
       FROM learning_quiz_attempts
      WHERE user_id = ? AND created_at >= ?
      GROUP BY day ORDER BY day`,
    userId,
    new Date(Date.now() - 13 * 24 * 60 * 60 * 1000).toISOString()
  );
  const accuracyByCourse = new Map(
    accuracyRows.map((row) => [row.courseId, Number(row.rate) || 0])
  );
  const reviewTotal = Number(review?.total || 0);
  const reviewReviewed = Number(review?.reviewed || 0);
  return {
    attempts: Number(attempts?.total || 0),
    correct: Number(attempts?.correct || 0),
    firstAttempts: Number(firstAttempts?.total || 0),
    firstAttemptAccuracy: Number(firstAttempts?.rate || 0),
    dueReviews: Number(due?.total || 0),
    completedLessons: Number(progress?.total || 0),
    attemptsLast7Days: Number(week?.total || 0),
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

export async function getLearningGraph(db, userId) {
  const courses = await getLearningState(db, userId);
  const attemptRows = await all(
    db,
    `SELECT a.course_id, a.lesson_id, COUNT(*) AS attempts, SUM(a.correct) AS correct
     FROM learning_quiz_attempts a
     JOIN (
       SELECT course_id, lesson_id, item_index, MIN(id) AS first_id
       FROM learning_quiz_attempts WHERE user_id = ?
       GROUP BY course_id, lesson_id, item_index
     ) first ON first.first_id = a.id
     WHERE a.user_id = ?
     GROUP BY a.course_id, a.lesson_id`,
    userId,
    userId
  );
  const reviewRows = await all(
    db,
    `SELECT course_id, lesson_id, COUNT(*) AS due FROM learning_review_items
     WHERE user_id = ? AND due_at <= ? GROUP BY course_id, lesson_id`,
    userId,
    now()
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

export async function getLearningEffect(db, userId) {
  const courses = await getLearningState(db, userId);
  const placementRows = await all(
    db,
    `SELECT payload_json, created_at FROM learning_events
     WHERE user_id = ? AND event_type = 'placement_completed'
     ORDER BY created_at DESC`,
    userId
  );
  const attemptRows = await all(
    db,
    `SELECT a.course_id, COUNT(*) AS attempts, AVG(a.correct) AS rate
     FROM learning_quiz_attempts a
     JOIN (
       SELECT course_id, lesson_id, item_index, MIN(id) AS first_id
       FROM learning_quiz_attempts WHERE user_id = ?
       GROUP BY course_id, lesson_id, item_index
     ) first ON first.first_id = a.id
     WHERE a.user_id = ?
     GROUP BY a.course_id`,
    userId,
    userId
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

// ---------- 后台任务 ----------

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

export async function createBackgroundJob(db, { userId, type, input, stage = 'outline' }) {
  const id = randomUUID();
  const at = now();
  await run(
    db,
    `INSERT INTO learning_generation_jobs
      (id, user_id, type, status, stage, completed, total, input_json, attempts,
       max_attempts, cancel_requested, next_run_at, created_at, updated_at)
     VALUES (?, ?, ?, 'queued', ?, 0, 0, ?, 0, 3, 0, ?, ?, ?)`,
    id,
    userId,
    type,
    stage,
    JSON.stringify(input),
    at,
    at,
    at
  );
  return id;
}

export async function updateGenerationJobRecord(db, id, patch) {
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
  values.push(now(), id);
  await run(
    db,
    `UPDATE learning_generation_jobs SET ${assignments.join(', ')} WHERE id = ?`,
    ...values
  );
}

export async function getGenerationJobRecord(db, id, userId) {
  const row = await first(
    db,
    'SELECT * FROM learning_generation_jobs WHERE id = ? AND user_id = ?',
    id,
    userId
  );
  return generationJobFromRow(row);
}

export async function getGenerationJobById(db, id) {
  const row = await first(db, 'SELECT * FROM learning_generation_jobs WHERE id = ?', id);
  return row ? { ...generationJobFromRow(row), input: parseJson(row.input_json, null) } : null;
}

export async function claimJobById(db, id, workerId, leaseMs = 10 * 60 * 1000) {
  const at = now();
  const row = await first(
    db,
    `UPDATE learning_generation_jobs
     SET status = 'running', worker_id = ?, lease_until = ?, attempts = attempts + 1,
         error = NULL, heartbeat_at = ?, updated_at = ?
     WHERE id = ? AND status = 'queued' AND cancel_requested = 0
     RETURNING *`,
    workerId,
    new Date(Date.now() + leaseMs).toISOString(),
    at,
    at,
    id
  );
  if (!row) return null;
  return {
    ...generationJobFromRow(row),
    status: 'running',
    workerId,
    attempts: Number(row.attempts) + 1,
    input: parseJson(row.input_json, null),
  };
}

export async function getJobStatus(db, id) {
  const row = await first(
    db,
    'SELECT status, cancel_requested FROM learning_generation_jobs WHERE id = ?',
    id
  );
  return row || null;
}

export async function isJobCancelled(db, id) {
  const row = await first(
    db,
    'SELECT cancel_requested, status FROM learning_generation_jobs WHERE id = ?',
    id
  );
  return Boolean(row?.cancel_requested) || row?.status === 'cancelled';
}

export async function completeJob(db, id, workerId, { course, result, total }) {
  const at = now();
  await run(
    db,
    `UPDATE learning_generation_jobs
     SET status = 'completed', stage = 'done', completed = ?, total = ?,
         course_json = ?, result_json = ?, error = NULL, lease_until = NULL,
         worker_id = NULL, heartbeat_at = NULL, updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    total,
    total,
    course ? JSON.stringify(course) : null,
    result ? JSON.stringify(result) : null,
    at,
    id,
    workerId
  );
}

export async function failJob(db, id, workerId, message, { retryable = true } = {}) {
  const at = new Date();
  const row = await first(
    db,
    `SELECT attempts, max_attempts FROM learning_generation_jobs
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    id,
    workerId
  );
  if (!row) return;
  const shouldRetry = retryable && Number(row.attempts) < Number(row.max_attempts);
  await run(
    db,
    `UPDATE learning_generation_jobs
     SET status = ?, error = ?, next_run_at = ?, lease_until = NULL, worker_id = NULL,
         heartbeat_at = NULL, updated_at = ?
     WHERE id = ? AND worker_id = ? AND status = 'running'`,
    shouldRetry ? 'queued' : 'failed',
    String(message).slice(0, 1000),
    shouldRetry ? new Date(at.getTime() + 5000 * Number(row.attempts)).toISOString() : null,
    at.toISOString(),
    id,
    workerId
  );
}

export async function cancelBackgroundJob(db, id, userId) {
  await run(
    db,
    `UPDATE learning_generation_jobs
     SET cancel_requested = 1,
         status = CASE WHEN status = 'queued' THEN 'cancelled' ELSE status END,
         updated_at = ?
     WHERE id = ? AND user_id = ? AND status IN ('queued', 'running')`,
    now(),
    id,
    userId
  );
  return getGenerationJobRecord(db, id, userId);
}

// ---------- 限流 ----------

export async function consumeRateLimit(db, { bucketKey, windowMs, max, at = new Date() }) {
  const resetAt = new Date(at.getTime() + windowMs).toISOString();
  const row = await first(
    db,
    `INSERT INTO learning_rate_limits (bucket_key, count, window_start, expires_at)
     VALUES (?, 1, ?, ?)
     ON CONFLICT (bucket_key) DO UPDATE SET
       count = CASE WHEN learning_rate_limits.expires_at <= ? THEN 1
                    ELSE learning_rate_limits.count + 1 END,
       window_start = CASE WHEN learning_rate_limits.expires_at <= ? THEN excluded.window_start
                           ELSE learning_rate_limits.window_start END,
       expires_at = CASE WHEN learning_rate_limits.expires_at <= ? THEN excluded.expires_at
                         ELSE learning_rate_limits.expires_at END
     RETURNING count, expires_at`,
    bucketKey,
    at.toISOString(),
    resetAt,
    at.toISOString(),
    at.toISOString(),
    at.toISOString()
  );
  if (!row) return { allowed: true, remaining: Math.max(0, max - 1) };
  if (Number(row.count) > max) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((new Date(isoDate(row.expires_at)) - at) / 1000)),
    };
  }
  return { allowed: true, remaining: Math.max(0, max - Number(row.count)) };
}
