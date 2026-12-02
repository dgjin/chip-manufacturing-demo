// Cloudflare Worker 入口：把 Express 版 API 原样搬到 Workers + D1。
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { cors } from 'hono/cors';
import { HttpError } from '../../server/errors.js';
import {
  generateCourse as generateCourseWithModel,
  regenerateLesson as regenerateLessonWithModel,
  testModel,
  validateCourseInput,
  validateDraftCourse,
  validateModelConfig,
} from '../../server/ai.js';
import { createSessionToken } from '../../server/auth.js';
import { isAdminEmail } from '../../server/admin.js';
import { fetchWebSource } from '../../server/webSource.js';
import { collectResearch } from '../../server/webResearch.js';
import { looksTechnical } from '../../server/topicRules.js';
import {
  buildLessonScript,
  narrationKey,
  NARRATION_VOICES,
  resolveVoice,
} from '../../server/narration.js';
import * as store from './store.js';

const SESSION_COOKIE = 'zhixu_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const app = new Hono();

app.use('*', async (c, next) => {
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  await next();
});

app.use(
  '/api/*',
  cors({
    origin: (origin) => origin,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

function db(c) {
  return c.env.DB;
}

function modelSecret(c) {
  return c.env.AI_CONFIG_SECRET;
}

app.use('/api/*', async (c, next) => {
  await authenticate(c);
  await next();
});

async function authenticate(c) {
  const token = getCookie(c, SESSION_COOKIE) || null;
  c.set('token', token);
  c.set('user', token ? await store.getUserBySession(db(c), token) : null);
}

function requireUser(c) {
  const user = c.get('user');
  if (!user) throw new HttpError(401, '请先登录后继续');
  return user;
}

function sessionCookieOptions(c) {
  const url = new URL(c.req.url);
  return {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: url.protocol === 'https:',
  };
}

function validateAuthInput(body, requireName) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new HttpError(400, '请输入有效的邮箱地址');
  }
  if (password.length < 8 || password.length > 128) {
    throw new HttpError(400, '密码长度需要为 8–128 个字符');
  }
  if (requireName && (!displayName || displayName.length > 50)) {
    throw new HttpError(400, '昵称长度需要为 1–50 个字符');
  }
  return { email, displayName, password };
}

async function enforceRateLimit(c, { name, windowMs, max }) {
  const ip = c.req.header('cf-connecting-ip') || 'unknown';
  const result = await store.consumeRateLimit(db(c), {
    bucketKey: `${name}:${ip}`,
    windowMs,
    max,
  });
  if (!result.allowed) {
    throw new HttpError(429, `请求过于频繁，请 ${result.retryAfter} 秒后重试`);
  }
}

async function body(c) {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
}

app.get('/api/admin/users', async (c) => {
  const user = requireUser(c);
  if (!isAdminEmail(user.email, c.env.ADMIN_EMAILS)) {
    return c.json({ message: '只有管理员可以查看用户统计' }, 403);
  }
  return c.json(await store.getUserActivityOverview(db(c)));
});

app.get('/api/health', (c) =>
  c.json({ status: 'ok', version: c.env.APP_VERSION || 'dev', runtime: 'workers' })
);

app.get('/api/ready', async (c) => {
  try {
    await store.pingDatabase(db(c));
    return c.json({ status: 'ready', database: 'd1' });
  } catch (error) {
    return c.json({ status: 'not_ready', message: error.message }, 503);
  }
});

// ---------- 认证 ----------

app.post('/api/auth/register', async (c) => {
  await enforceRateLimit(c, { name: 'auth', windowMs: 15 * 60 * 1000, max: 40 });
  const input = validateAuthInput(await body(c), true);
  const user = await store.registerUser(db(c), input);
  const token = createSessionToken();
  await store.createSession(db(c), user.id, token);
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions(c));
  await store.logLearningEvent(db(c), user.id, 'login', { via: 'register' });
  return c.json({ user: { ...user, isAdmin: isAdminEmail(user.email, c.env.ADMIN_EMAILS) } }, 201);
});

app.post('/api/auth/login', async (c) => {
  await enforceRateLimit(c, { name: 'auth', windowMs: 15 * 60 * 1000, max: 40 });
  const { email, password } = validateAuthInput(await body(c), false);
  const user = await store.loginUser(db(c), email, password);
  if (!user) return c.json({ message: '邮箱或密码不正确' }, 401);
  const token = createSessionToken();
  await store.createSession(db(c), user.id, token);
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions(c));
  await store.logLearningEvent(db(c), user.id, 'login', { via: 'login' });
  return c.json({ user: { ...user, isAdmin: isAdminEmail(user.email, c.env.ADMIN_EMAILS) } });
});

app.post('/api/auth/logout', async (c) => {
  await store.deleteSession(db(c), c.get('token') || null);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.body(null, 204);
});

app.get('/api/auth/me', async (c) => {
  const user = c.get('user');
  return c.json({
    user: user ? { ...user, isAdmin: isAdminEmail(user.email, c.env.ADMIN_EMAILS) } : null,
  });
});

// ---------- 模型配置 ----------

app.patch('/api/auth/profile', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  const displayName = typeof payload?.displayName === 'string' ? payload.displayName.trim() : '';
  if (!displayName || displayName.length > 50) {
    return c.json({ message: '昵称长度需要为 1–50 个字符' }, 400);
  }
  return c.json({ user: await store.updateUserProfile(db(c), user.id, displayName) });
});

app.post('/api/auth/password', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  const currentPassword =
    typeof payload?.currentPassword === 'string' ? payload.currentPassword : '';
  const newPassword = typeof payload?.newPassword === 'string' ? payload.newPassword : '';
  if (!currentPassword) return c.json({ message: '请输入当前密码' }, 400);
  if (newPassword.length < 8 || newPassword.length > 128) {
    return c.json({ message: '新密码长度需要为 8–128 个字符' }, 400);
  }
  if (!(await store.verifyUserPassword(db(c), user.id, currentPassword))) {
    return c.json({ message: '当前密码不正确' }, 400);
  }
  await store.updateUserPassword(db(c), user.id, newPassword);
  await store.deleteOtherSessions(db(c), user.id, c.get('token') || '');
  return c.body(null, 204);
});

app.get('/api/ai/config', async (c) => {
  const user = requireUser(c);
  return c.json({ config: await store.getModelConfig(db(c), user.id) });
});

app.put('/api/ai/config', async (c) => {
  const user = requireUser(c);
  const input = validateModelConfig(await body(c));
  return c.json({
    config: await store.saveModelConfig(db(c), user.id, input, modelSecret(c)),
  });
});

app.delete('/api/ai/config', async (c) => {
  const user = requireUser(c);
  await store.deleteModelConfig(db(c), user.id);
  return c.json({ cleared: true });
});

app.post('/api/ai/config/test', async (c) => {
  const user = requireUser(c);
  const credentials = await store.getModelCredentials(db(c), user.id, modelSecret(c));
  await testModel(credentials);
  return c.json({ ok: true, model: credentials.model });
});

// ---------- 网页来源 ----------

app.post('/api/ai/documents/fetch-url', async (c) => {
  requireUser(c);
  await enforceRateLimit(c, { name: 'web-source', windowMs: 60 * 60 * 1000, max: 20 });
  return c.json({ document: await fetchWebSource((await body(c))?.url) });
});

app.post('/api/ai/documents/extract', async (c) => {
  requireUser(c);
  let form;
  try {
    form = await c.req.formData();
  } catch {
    return c.json({ message: '请上传文件后再提交' }, 400);
  }
  const file = form.get('document');
  if (!file || typeof file === 'string') {
    return c.json({ message: '请选择要导入的文件' }, 400);
  }
  const name = String(file.name || '').trim();
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (!['.txt', '.md'].includes(extension)) {
    return c.json(
      { message: '线上只支持上传 TXT / MD；PDF / Word 请用本地服务或在下方粘贴文本、抓取网页' },
      501
    );
  }
  if (file.size > 12 * 1024 * 1024) {
    return c.json({ message: '文件超过 12MB，请拆分后再导入' }, 400);
  }
  const raw = await file.text();
  const text = raw
    .replace(/^.\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!text) return c.json({ message: '文件里没有可用的文字' }, 400);
  if (text.length > 50000) {
    return c.json({ message: '提取文字超过 50,000 字符，请拆分或精简后再导入' }, 400);
  }
  return c.json({ document: { name, text, characterCount: text.length } });
});

// ---------- 朗读：有 R2 绑定就发预生成音频，否则交给浏览器语音 ----------

app.post('/api/ai/narration-audio', async (c) => {
  await enforceRateLimit(c, { name: 'narration', windowMs: 60 * 60 * 1000, max: 120 });
  const payload = await body(c);
  const courseId = typeof payload?.courseId === 'string' ? payload.courseId : '';
  const lessonId = typeof payload?.lessonId === 'string' ? payload.lessonId : '';
  if (!courseId || !lessonId) return c.json({ message: '课程或章节标识无效' }, 400);

  const user = c.get('user');
  const courses = await store.getLearningState(db(c), user?.id || null);
  const course = courses.find((item) => item.id === courseId);
  const lesson = course?.lessons.find((item) => item.id === lessonId);
  if (!lesson) return c.json({ message: '章节不存在或不可见' }, 404);

  const voice = resolveVoice(payload?.voice);
  const script = buildLessonScript(lesson);
  const key = await narrationKey(voice.key, script);

  // 预生成的音频作为静态资源随 Worker 一起发布：npm run narration:build
  // SPA 回退会让不存在的路径也返回 index.html（200），必须用 content-type 区分
  const loadAsset = async (voiceKey, keyValue) => {
    const path = `/narration/${courseId}__${lessonId}__${voiceKey}__${keyValue.slice(0, 8)}.mp3`;
    const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url)));
    const isAudio = (response.headers.get('content-type') || '').startsWith('audio/');
    return response.ok && isAudio ? response : null;
  };

  const requested = await loadAsset(voice.key, key);
  const fallbackVoice = requested ? null : NARRATION_VOICES[0];
  const asset =
    requested ||
    (voice.key === NARRATION_VOICES[0].key
      ? null
      : await loadAsset(
          NARRATION_VOICES[0].key,
          await narrationKey(NARRATION_VOICES[0].key, script)
        ));

  if (asset) {
    const usedVoice = requested ? voice : fallbackVoice;
    return new Response(asset.body, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, max-age=86400',
        'X-Narration-Voice': usedVoice.voice,
        'X-Narration-Source': 'asset',
        'X-Narration-Fallback': requested ? '0' : '1',
      },
    });
  }

  c.header('Cache-Control', 'no-store');
  return c.json(
    {
      message: '这台部署还没有为这一节生成语音，可改用浏览器朗读',
      fallback: 'browser',
    },
    503
  );
});

// ---------- 课程生成任务 ----------

app.post('/api/ai/generate-course/jobs', async (c) => {
  const user = requireUser(c);
  await enforceRateLimit(c, { name: 'generation', windowMs: 60 * 60 * 1000, max: 20 });
  const input = validateCourseInput(await body(c));
  await store.getModelCredentials(db(c), user.id, modelSecret(c));
  const jobId = await store.createBackgroundJob(db(c), {
    userId: user.id,
    type: 'generation',
    input,
    stage: 'outline',
  });
  await store.logLearningEvent(db(c), user.id, 'generation_started', {
    jobId,
    lessonCount: input.lessonCount,
    hasDocument: Boolean(input.sourceDocument),
  });
  await c.env.JOBS.send({ jobId });
  return c.json({ jobId }, 202);
});

app.post('/api/ai/refine-course/jobs', async (c) => {
  const user = requireUser(c);
  await enforceRateLimit(c, { name: 'generation', windowMs: 60 * 60 * 1000, max: 20 });
  const payload = await body(c);
  const instruction = typeof payload?.instruction === 'string' ? payload.instruction.trim() : '';
  if (!instruction || instruction.length > 1000) {
    return c.json({ message: '请填写 1–1000 字的完善要求' }, 400);
  }
  const course = validateDraftCourse(payload?.course);
  if (JSON.stringify(course).length > 500000) {
    return c.json({ message: '课程草稿过大' }, 400);
  }
  const lessonIds = Array.isArray(payload?.lessonIds)
    ? [...new Set(payload.lessonIds.filter((id) => typeof id === 'string'))]
    : [];
  if (
    lessonIds.length < 1 ||
    lessonIds.length > 10 ||
    lessonIds.some((id) => !course.lessons.some((lesson) => lesson.id === id))
  ) {
    return c.json({ message: '请选择要完善的章节' }, 400);
  }
  await store.getModelCredentials(db(c), user.id, modelSecret(c));
  const jobId = await store.createBackgroundJob(db(c), {
    userId: user.id,
    type: 'refinement',
    input: { course, instruction, lessonIds },
    stage: 'lessons',
  });
  await store.logLearningEvent(db(c), user.id, 'refinement_started', {
    jobId,
    lessonCount: lessonIds.length,
  });
  await c.env.JOBS.send({ jobId });
  return c.json({ jobId }, 202);
});

app.get('/api/ai/generate-course/jobs/:jobId', async (c) => {
  const user = requireUser(c);
  const job = await store.getGenerationJobRecord(db(c), c.req.param('jobId'), user.id);
  if (!job) return c.json({ message: '生成任务不存在或已过期' }, 404);
  return c.json({ job });
});

app.post('/api/ai/generate-course/jobs/:jobId/cancel', async (c) => {
  const user = requireUser(c);
  const job = await store.cancelBackgroundJob(db(c), c.req.param('jobId'), user.id);
  if (!job) return c.json({ message: '生成任务不存在或已过期' }, 404);
  return c.json({ job });
});

app.post('/api/ai/generate-course', async (c) => {
  const user = requireUser(c);
  await enforceRateLimit(c, { name: 'generation', windowMs: 60 * 60 * 1000, max: 20 });
  const input = validateCourseInput(await body(c));
  const credentials = await store.getModelCredentials(db(c), user.id, modelSecret(c));
  const course = await generateCourseWithModel(credentials, input, user);
  return c.json({ course }, 201);
});

// ---------- 视频渲染：Workers 上没有 ffmpeg ----------

app.post('/api/ai/visuals/render', async (c) => {
  requireUser(c);
  return c.json({ message: '当前 Cloudflare 部署未启用视频渲染' }, 503);
});

app.post('/api/ai/visuals/jobs', async (c) => {
  requireUser(c);
  return c.json({ message: '当前 Cloudflare 部署未启用视频渲染' }, 503);
});

app.get('/api/ai/visuals/jobs/:jobId', async (c) => {
  requireUser(c);
  return c.json({ message: '渲染任务不存在' }, 404);
});

app.post('/api/ai/visuals/jobs/:jobId/cancel', async (c) => {
  requireUser(c);
  return c.json({ message: '渲染任务不存在' }, 404);
});

app.get('/api/ai/visuals/assets/:name', async (c) => c.json({ message: '视频不存在' }, 404));

// ---------- 学习状态 ----------

app.get('/api/learning/state', async (c) => {
  const user = c.get('user');
  return c.json({ courses: await store.getLearningState(db(c), user?.id || null) });
});

app.post('/api/learning/import', async (c) => {
  const user = requireUser(c);
  const courses = (await body(c))?.courses;
  if (!Array.isArray(courses) || courses.length > 200) {
    return c.json({ message: 'Invalid course collection' }, 400);
  }
  const valid = courses.every(
    (course) =>
      typeof course?.id === 'string' &&
      typeof course?.title === 'string' &&
      Array.isArray(course?.lessons) &&
      course.lessons.length <= 100
  );
  if (!valid) return c.json({ message: 'Invalid course data' }, 400);
  return c.json({ imported: await store.importCourses(db(c), courses, user.id) });
});

app.post('/api/learning/courses', async (c) => {
  const user = requireUser(c);
  const course = (await body(c))?.course;
  if (!course?.id || !course?.title || !Array.isArray(course?.lessons) || !course.lessons.length) {
    return c.json({ message: 'Invalid course data' }, 400);
  }
  await store.saveCourse(db(c), course, user.id);
  return c.json({ saved: true }, 201);
});

app.patch('/api/learning/courses/:courseId', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  const allowed = [
    'title',
    'topic',
    'category',
    'description',
    'difficulty',
    'favorite',
    'lastLessonId',
    'visibility',
  ];
  if (Object.keys(payload).some((key) => !allowed.includes(key))) {
    return c.json({ message: '包含不允许修改的字段' }, 400);
  }
  for (const key of ['title', 'topic', 'category', 'description', 'difficulty', 'lastLessonId']) {
    if (key in payload && typeof payload[key] !== 'string') {
      return c.json({ message: '课程字段格式无效' }, 400);
    }
  }
  if ('favorite' in payload && typeof payload.favorite !== 'boolean') {
    return c.json({ message: '收藏状态格式无效' }, 400);
  }
  if ('visibility' in payload && !['private', 'shared'].includes(payload.visibility)) {
    return c.json({ message: '课程可见性无效' }, 400);
  }
  if ('title' in payload && (!payload.title.trim() || payload.title.length > 255)) {
    return c.json({ message: '课程名称长度无效' }, 400);
  }
  await store.updateCourse(db(c), c.req.param('courseId'), user.id, payload);
  return c.json({ saved: true });
});

app.delete('/api/learning/courses/:courseId', async (c) => {
  const user = requireUser(c);
  await store.deleteCourse(db(c), c.req.param('courseId'), user.id);
  return c.body(null, 204);
});

app.put('/api/learning/courses/:courseId/lessons/:lessonId/progress', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  if (typeof payload?.completed !== 'boolean') {
    return c.json({ message: '学习进度格式无效' }, 400);
  }
  await store.setLessonProgress(
    db(c),
    c.req.param('courseId'),
    c.req.param('lessonId'),
    payload.completed,
    user.id
  );
  return c.json({ saved: true });
});

app.put('/api/learning/courses/:courseId/lessons/:lessonId/note', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  if (typeof payload?.note !== 'string' || payload.note.length > 20000) {
    return c.json({ message: 'Invalid note' }, 400);
  }
  await store.saveLessonNote(
    db(c),
    c.req.param('courseId'),
    c.req.param('lessonId'),
    payload.note,
    user.id
  );
  return c.json({ saved: true });
});

app.get('/api/learning/courses/:courseId/lessons/:lessonId/versions', async (c) => {
  const user = requireUser(c);
  return c.json({
    versions: await store.listLessonVersions(
      db(c),
      c.req.param('courseId'),
      c.req.param('lessonId'),
      user.id
    ),
  });
});

app.post(
  '/api/learning/courses/:courseId/lessons/:lessonId/versions/:version/restore',
  async (c) => {
    const user = requireUser(c);
    const version = Number(c.req.param('version'));
    if (!Number.isInteger(version) || version < 1) {
      return c.json({ message: '版本号无效' }, 400);
    }
    const lesson = await store.restoreLessonVersion(
      db(c),
      c.req.param('courseId'),
      c.req.param('lessonId'),
      version,
      user.id
    );
    return c.json({ lesson });
  }
);

app.post('/api/learning/courses/:courseId/lessons/:lessonId/regenerate', async (c) => {
  const user = requireUser(c);
  await enforceRateLimit(c, { name: 'generation', windowMs: 60 * 60 * 1000, max: 20 });
  const payload = await body(c);
  const instruction = typeof payload?.instruction === 'string' ? payload.instruction.trim() : '';
  if (instruction.length > 1000) {
    return c.json({ message: '重写要求不能超过 1000 字' }, 400);
  }
  const courses = await store.getLearningState(db(c), user.id);
  const course = courses.find((item) => item.id === c.req.param('courseId'));
  if (!course) return c.json({ message: '课程不存在或不可见' }, 404);
  if (course.ownerId !== user.id) return c.json({ message: '只有课程创建者可以重写章节' }, 403);
  const lesson = course.lessons.find((item) => item.id === c.req.param('lessonId'));
  if (!lesson) return c.json({ message: '章节不存在' }, 404);
  const credentials = await store.getModelCredentials(db(c), user.id, modelSecret(c));
  const revised = await regenerateLessonWithModel(credentials, course, lesson, instruction);
  const contentVersion = await store.updateLessonContent(
    db(c),
    course.id,
    lesson.id,
    revised,
    user.id
  );
  return c.json({ lesson: { ...revised, id: lesson.id, contentVersion } });
});

app.post('/api/learning/courses/:courseId/reset-progress', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  await store.resetCourseProgress(db(c), c.req.param('courseId'), payload?.firstLessonId, user.id);
  return c.json({ saved: true });
});

app.post('/api/learning/attempts', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  const courseId = typeof payload.courseId === 'string' ? payload.courseId.trim() : '';
  const lessonId = typeof payload.lessonId === 'string' ? payload.lessonId.trim() : '';
  if (!courseId || courseId.length > 100 || !lessonId || lessonId.length > 120) {
    return c.json({ message: '课程或章节标识无效' }, 400);
  }
  if (!Number.isInteger(payload.itemIndex) || payload.itemIndex < 0 || payload.itemIndex > 30) {
    return c.json({ message: '题目序号无效' }, 400);
  }
  if (
    (!Array.isArray(payload.selectedIndexes) || !payload.selectedIndexes.length) &&
    (!Number.isInteger(payload.selectedIndex) ||
      payload.selectedIndex < 0 ||
      payload.selectedIndex > 3)
  ) {
    return c.json({ message: '选项序号无效' }, 400);
  }
  const selectedIndexes = Array.isArray(payload.selectedIndexes)
    ? payload.selectedIndexes.filter((value) => Number.isInteger(value) && value >= 0 && value <= 3)
    : null;
  const durationMs = Number.isInteger(payload.durationMs)
    ? Math.min(Math.max(payload.durationMs, 0), 3600000)
    : null;
  const source = ['lesson', 'review'].includes(payload.source) ? payload.source : 'lesson';
  const result = await store.recordQuizAttempt(
    db(c),
    {
      courseId,
      lessonId,
      itemIndex: payload.itemIndex,
      selectedIndex: payload.selectedIndex,
      ...(selectedIndexes?.length ? { selectedIndexes } : {}),
      durationMs,
      source,
    },
    user.id
  );
  return c.json(result);
});

app.get('/api/learning/reviews', async (c) => {
  const user = requireUser(c);
  return c.json({ items: await store.getDueReviews(db(c), user.id) });
});

app.post('/api/learning/events', async (c) => {
  const user = requireUser(c);
  const payload = await body(c);
  const allowed = ['lesson_viewed', 'demo_played', 'review_started', 'placement_completed'];
  const type = typeof payload?.type === 'string' ? payload.type : '';
  if (!allowed.includes(type)) return c.json({ message: '事件类型无效' }, 400);
  const data = payload?.payload && typeof payload.payload === 'object' ? payload.payload : {};
  if (JSON.stringify(data).length > 2000) return c.json({ message: '事件内容过大' }, 400);
  await store.logLearningEvent(db(c), user.id, type, data);
  return c.body(null, 204);
});

app.get('/api/learning/effect', async (c) => {
  const user = requireUser(c);
  return c.json({ effect: await store.getLearningEffect(db(c), user.id) });
});

app.get('/api/learning/graph', async (c) => {
  const user = requireUser(c);
  return c.json({ graph: await store.getLearningGraph(db(c), user.id) });
});

app.get('/api/learning/analytics', async (c) => {
  const user = requireUser(c);
  return c.json({ analytics: await store.getLearningAnalytics(db(c), user.id) });
});

app.use('/api/*', (c) => c.json({ message: 'API not found' }, 404));

app.notFound((c) => {
  if (new URL(c.req.url).pathname.startsWith('/api/')) {
    return c.json({ message: 'API not found' }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

app.onError((error, c) => {
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) console.error('worker_error', error.message, error.stack);
  return c.json({ message: error.expose ? error.message : '服务器开小差了，请稍后重试' }, status);
});

// 技术/工艺类且用户允许联网时，先检索公开资料；检索不到就让任务失败，不凭空生成。
async function prepareGenerationInput(env, job) {
  const input = job.input || {};
  if (!input.allowWebResearch || input.sourceDocument) return input;
  if (!looksTechnical(input.topic, input.category)) return input;
  await store.updateGenerationJobRecord(env.DB, job.id, {
    stage: 'research',
    completed: 0,
    total: 0,
  });
  const research = await collectResearch(input.topic);
  return {
    ...input,
    sourceDocument: research.sourceDocument,
    strictSource: true,
    allowWebResearch: false,
  };
}

// 后台任务消费者：从 D1 认领任务并跑生成，进度实时写回。
async function processJob(env, jobId) {
  const workerId = `queue-${Date.now()}`;
  const job = await store.claimJobById(env.DB, jobId, workerId);
  if (!job) return null;

  const user = { id: job.userId };
  try {
    const credentials = await store.getModelCredentials(env.DB, job.userId, env.AI_CONFIG_SECRET);
    if (job.type === 'generation') {
      const input = await prepareGenerationInput(env, job);
      const course = await generateCourseWithModel(credentials, input, user, {
        onProgress: (progress) =>
          store.updateGenerationJobRecord(env.DB, job.id, {
            stage: progress.stage,
            completed: progress.completed,
            total: progress.total,
          }),
      });
      await store.completeJob(env.DB, job.id, workerId, {
        course,
        total: course.lessons?.length || 0,
      });
      return { retry: false };
    }

    const { course, instruction, lessonIds } = job.input;
    const lessons = [];
    for (const lessonId of lessonIds) {
      const lesson = course.lessons.find((item) => item.id === lessonId);
      if (!lesson) continue;
      lessons.push(await regenerateLessonWithModel(credentials, course, lesson, instruction));
    }
    await store.completeJob(env.DB, job.id, workerId, {
      result: { lessons },
      total: lessons.length,
    });
    return { retry: false };
  } catch (error) {
    await store.failJob(env.DB, job.id, workerId, error.message);
    const status = await store.getJobStatus(env.DB, job.id);
    return { retry: status?.status === 'queued' };
  }
}

export default {
  fetch: (request, env, ctx) => app.fetch(request, env, ctx),
  async queue(batch, env) {
    for (const message of batch.messages) {
      const jobId = message.body?.jobId;
      try {
        const outcome = await processJob(env, jobId);
        message.ack();
        if (outcome?.retry) {
          await env.JOBS.send({ jobId }, { delaySeconds: 15 });
        }
      } catch (error) {
        console.error('queue_job_failed', error.message);
        message.retry();
      }
    }
  },
};
