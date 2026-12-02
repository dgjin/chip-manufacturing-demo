import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  generateCourse as generateCourseWithModel,
  regenerateLesson as regenerateLessonWithModel,
  testModel,
  validateCourseInput,
  validateDraftCourse,
  validateModelConfig,
} from './ai.js';
import {
  clearSessionCookie,
  createSessionToken,
  getSessionToken,
  setSessionCookie,
} from './auth.js';
import { documentUpload, extractDocument } from './documents.js';
import { isAdminEmail } from './admin.js';
import { config } from './config.js';
import { logger, requestLogger } from './logger.js';
import { metricsSnapshot } from './metrics.js';
import { createDatabaseRateLimiter, createRateLimiter, securityHeaders } from './security.js';
import { normalizeRenderDemo, renderVisual, visualAssetPath } from './visualRender.js';
import { fetchWebSource } from './webSource.js';
import { buildLessonScript, narrationKey, resolveVoice } from './narration.js';
import { synthesizeNarration } from './narrationAudio.js';
import {
  cancelBackgroundJob,
  closeDatabase,
  createBackgroundJob,
  createSession,
  deleteCourse,
  deleteModelConfig,
  deleteSession,
  getDueReviews,
  getGenerationJobRecord,
  getLearningAnalytics,
  getLearningEffect,
  getLearningGraph,
  getLearningState,
  getModelConfig,
  pingDatabase,
  getModelCredentials,
  getUserActivityOverview,
  getUserBySession,
  importCourses,
  initializeDatabase,
  listLessonVersions,
  logLearningEvent,
  loginUser,
  recordQuizAttempt,
  registerUser,
  resetCourseProgress,
  restoreLessonVersion,
  saveCourse,
  saveLessonNote,
  saveModelConfig,
  setLessonProgress,
  updateCourse,
  updateLessonContent,
  deleteOtherSessions,
  updateUserPassword,
  updateUserProfile,
  verifyUserPassword,
} from './db.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const distDirectory = path.resolve(currentDirectory, '../dist');
const app = express();
const trustedWebOrigins = new Set(config.webOrigins);
const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(securityHeaders);
app.use(requestLogger);
app.use(express.json({ limit: '10mb' }));
const rateLimiter = (options) =>
  config.rateLimitBackend === 'mysql'
    ? createDatabaseRateLimiter(options)
    : createRateLimiter(options);
const generationLimiter = rateLimiter({
  name: 'generate',
  windowMs: 60 * 60 * 1000,
  max: 20,
});
app.use('/api/auth', rateLimiter({ name: 'auth', windowMs: 15 * 60 * 1000, max: 40 }));
const visualRenderLimiter = rateLimiter({
  name: 'visual-render',
  windowMs: 60 * 60 * 1000,
  max: 12,
});
app.use('/api', (request, response, next) => {
  response.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.get('origin');
    const expectedOrigin = `${request.protocol}://${request.get('host')}`;
    if (origin && origin !== expectedOrigin && !trustedWebOrigins.has(origin)) {
      return response.status(403).json({ message: '请求来源无效' });
    }
  }
  next();
});

async function authenticate(request) {
  request.user = await getUserBySession(getSessionToken(request));
}

function requireUser(request) {
  if (!request.user) throw Object.assign(new Error('请先登录后继续'), { status: 401 });
  return request.user;
}

function validateAuthInput(body, requireName) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw Object.assign(new Error('请输入有效的邮箱地址'), { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    throw Object.assign(new Error('密码长度需要为 8–128 个字符'), { status: 400 });
  }
  if (requireName && (!displayName || displayName.length > 50)) {
    throw Object.assign(new Error('昵称长度需要为 1–50 个字符'), { status: 400 });
  }
  return { email, displayName, password };
}

app.post(
  '/api/auth/register',
  asyncRoute(async (request, response) => {
    const input = validateAuthInput(request.body, true);
    const user = await registerUser(input);
    const token = createSessionToken();
    await createSession(user.id, token);
    setSessionCookie(response, token, request.secure || config.secureCookies);
    response.status(201).json({ user });
  })
);

app.post(
  '/api/auth/login',
  asyncRoute(async (request, response) => {
    const { email, password } = validateAuthInput(request.body, false);
    const user = await loginUser(email, password);
    if (!user) return response.status(401).json({ message: '邮箱或密码不正确' });
    const token = createSessionToken();
    await createSession(user.id, token);
    setSessionCookie(response, token, request.secure || config.secureCookies);
    response.json({ user });
  })
);

app.post(
  '/api/auth/logout',
  asyncRoute(async (request, response) => {
    await deleteSession(getSessionToken(request));
    clearSessionCookie(response, request.secure || config.secureCookies);
    response.status(204).end();
  })
);

app.get(
  '/api/auth/me',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    response.json({ user: request.user || null });
  })
);

app.patch(
  '/api/auth/profile',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const displayName =
      typeof request.body?.displayName === 'string' ? request.body.displayName.trim() : '';
    if (!displayName || displayName.length > 50) {
      return response.status(400).json({ message: '昵称长度需要为 1–50 个字符' });
    }
    const updated = await updateUserProfile(user.id, displayName);
    response.json({ user: updated });
  })
);

app.post(
  '/api/auth/password',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const currentPassword =
      typeof request.body?.currentPassword === 'string' ? request.body.currentPassword : '';
    const newPassword =
      typeof request.body?.newPassword === 'string' ? request.body.newPassword : '';
    if (!currentPassword) {
      return response.status(400).json({ message: '请输入当前密码' });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return response.status(400).json({ message: '新密码长度需要为 8–128 个字符' });
    }
    if (!(await verifyUserPassword(user.id, currentPassword))) {
      return response.status(400).json({ message: '当前密码不正确' });
    }
    await updateUserPassword(user.id, newPassword);
    await deleteOtherSessions(user.id, getSessionToken(request));
    response.status(204).end();
  })
);

app.get(
  '/api/ai/config',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({ config: await getModelConfig(user.id) });
  })
);

app.put(
  '/api/ai/config',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const input = validateModelConfig(request.body);
    response.json({ config: await saveModelConfig(user.id, input) });
  })
);

app.delete(
  '/api/ai/config',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    await deleteModelConfig(user.id);
    response.status(204).end();
  })
);

app.post(
  '/api/ai/config/test',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const config = await getModelCredentials(user.id);
    await testModel(config);
    response.json({ ok: true, model: config.model });
  })
);

app.post(
  '/api/ai/documents/fetch-url',
  rateLimiter({ name: 'web-source', windowMs: 60 * 60 * 1000, max: 20 }),
  asyncRoute(async (request, response) => {
    await authenticate(request);
    requireUser(request);
    response.json({ document: await fetchWebSource(request.body?.url) });
  })
);

app.post(
  '/api/ai/documents/extract',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    requireUser(request);
    await new Promise((resolve, reject) => {
      documentUpload.single('document')(request, response, (error) => {
        if (error) reject(error);
        else resolve();
      });
    });
    response.json({ document: await extractDocument(request.file) });
  })
);

app.post(
  '/api/ai/narration-audio',
  rateLimiter({ name: 'narration', windowMs: 60 * 60 * 1000, max: 60 }),
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const courseId = typeof request.body?.courseId === 'string' ? request.body.courseId : '';
    const lessonId = typeof request.body?.lessonId === 'string' ? request.body.lessonId : '';
    if (!courseId || !lessonId) {
      return response.status(400).json({ message: '课程或章节标识无效' });
    }
    const courses = await getLearningState(request.user?.id || null);
    const course = courses.find((item) => item.id === courseId);
    if (!course) return response.status(404).json({ message: '课程不存在或不可见' });
    const lesson = course.lessons.find((item) => item.id === lessonId);
    if (!lesson) return response.status(404).json({ message: '章节不存在' });

    const voice = resolveVoice(request.body?.voice);
    const script = buildLessonScript(lesson);
    const key = await narrationKey(voice.key, script);
    const { buffer, cached } = await synthesizeNarration({
      text: script,
      voice: voice.voice,
      key,
    });
    if (request.body?.warm === true) {
      return response.status(204).end();
    }
    response.set('Content-Type', 'audio/mpeg');
    response.set('Content-Length', String(buffer.length));
    response.set('Cache-Control', 'private, max-age=86400');
    response.set('X-Narration-Voice', voice.voice);
    response.set('X-Narration-Cached', cached ? '1' : '0');
    return response.status(200).send(buffer);
  })
);

app.post(
  '/api/ai/generate-course/jobs',
  generationLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const input = validateCourseInput(request.body);
    await getModelCredentials(user.id);
    const jobId = await createBackgroundJob({
      userId: user.id,
      type: 'generation',
      input,
      stage: 'outline',
    });
    await logLearningEvent(user.id, 'generation_started', {
      jobId,
      lessonCount: input.lessonCount,
      hasDocument: Boolean(input.sourceDocument),
    });
    response.status(202).json({ jobId });
  })
);

app.post(
  '/api/ai/refine-course/jobs',
  generationLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const instruction =
      typeof request.body?.instruction === 'string' ? request.body.instruction.trim() : '';
    if (!instruction || instruction.length > 1000) {
      return response.status(400).json({ message: '请填写 1–1000 字的完善要求' });
    }
    const course = validateDraftCourse(request.body?.course);
    if (JSON.stringify(course).length > 500000) {
      return response.status(400).json({ message: '课程草稿过大' });
    }
    const lessonIds = Array.isArray(request.body?.lessonIds)
      ? [...new Set(request.body.lessonIds.filter((id) => typeof id === 'string'))]
      : [];
    if (
      lessonIds.length < 1 ||
      lessonIds.length > 10 ||
      lessonIds.some((id) => !course.lessons.some((lesson) => lesson.id === id))
    ) {
      return response.status(400).json({ message: '请选择要完善的章节' });
    }
    await getModelCredentials(user.id);
    const jobId = await createBackgroundJob({
      userId: user.id,
      type: 'refinement',
      input: { course, instruction, lessonIds },
      stage: 'lessons',
    });
    await logLearningEvent(user.id, 'refinement_started', { jobId, lessonCount: lessonIds.length });
    response.status(202).json({ jobId });
  })
);

app.get(
  '/api/ai/generate-course/jobs/:jobId',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const job = await getGenerationJobRecord(request.params.jobId, user.id);
    if (!job) return response.status(404).json({ message: '生成任务不存在或已过期' });
    response.json({ job });
  })
);

app.post(
  '/api/ai/generate-course/jobs/:jobId/cancel',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const job = await cancelBackgroundJob(request.params.jobId, user.id);
    if (!job) return response.status(404).json({ message: '生成任务不存在或已过期' });
    response.json({ job });
  })
);

app.post(
  '/api/ai/generate-course',
  generationLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const input = validateCourseInput(request.body);
    const config = await getModelCredentials(user.id);
    const course = await generateCourseWithModel(config, input, user);
    response.status(201).json({ course });
  })
);

app.get(
  '/api/admin/users',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    if (!isAdminEmail(user.email, config.adminEmails)) {
      return response.status(403).json({ message: '只有管理员可以查看用户统计' });
    }
    response.json(await getUserActivityOverview());
  })
);

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    version: config.version,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get(
  '/api/ready',
  asyncRoute(async (_request, response) => {
    try {
      await pingDatabase();
      response.json({ status: 'ready', database: config.db.name });
    } catch (error) {
      logger.error('readiness_failed', { message: error.message });
      response.status(503).json({ status: 'not_ready' });
    }
  })
);

app.get('/api/metrics', (request, response) => {
  if (!config.metricsToken) return response.status(404).json({ message: 'Not found' });
  if (request.get('authorization') !== `Bearer ${config.metricsToken}`) {
    return response.status(401).json({ message: 'Unauthorized' });
  }
  response.json(metricsSnapshot());
  return undefined;
});

app.get(
  '/api/learning/state',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    response.json({ courses: await getLearningState(request.user?.id || null) });
  })
);

app.post(
  '/api/learning/import',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const courses = request.body?.courses;
    if (!Array.isArray(courses) || courses.length > 200) {
      return response.status(400).json({ message: 'Invalid course collection' });
    }
    const valid = courses.every(
      (course) =>
        typeof course?.id === 'string' &&
        typeof course?.title === 'string' &&
        Array.isArray(course?.lessons) &&
        course.lessons.length <= 100
    );
    if (!valid) return response.status(400).json({ message: 'Invalid course data' });
    response.json({ imported: await importCourses(courses, user.id) });
  })
);

app.post(
  '/api/learning/courses',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const course = request.body?.course;
    if (
      !course?.id ||
      !course?.title ||
      !Array.isArray(course?.lessons) ||
      !course.lessons.length
    ) {
      return response.status(400).json({ message: 'Invalid course data' });
    }
    await saveCourse(course, user.id);
    response.status(201).json({ saved: true });
  })
);

app.patch(
  '/api/learning/courses/:courseId',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const body = request.body || {};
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
    if (Object.keys(body).some((key) => !allowed.includes(key))) {
      return response.status(400).json({ message: '包含不允许修改的字段' });
    }
    for (const key of ['title', 'topic', 'category', 'description', 'difficulty', 'lastLessonId']) {
      if (key in body && typeof body[key] !== 'string') {
        return response.status(400).json({ message: '课程字段格式无效' });
      }
    }
    if ('favorite' in body && typeof body.favorite !== 'boolean') {
      return response.status(400).json({ message: '收藏状态格式无效' });
    }
    if ('visibility' in body && !['private', 'shared'].includes(body.visibility)) {
      return response.status(400).json({ message: '课程可见性无效' });
    }
    if ('title' in body && (!body.title.trim() || body.title.length > 255)) {
      return response.status(400).json({ message: '课程名称长度无效' });
    }
    await updateCourse(request.params.courseId, user.id, body);
    response.json({ saved: true });
  })
);

app.delete(
  '/api/learning/courses/:courseId',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    await deleteCourse(request.params.courseId, user.id);
    response.status(204).end();
  })
);

app.put(
  '/api/learning/courses/:courseId/lessons/:lessonId/progress',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    if (typeof request.body?.completed !== 'boolean') {
      return response.status(400).json({ message: '学习进度格式无效' });
    }
    await setLessonProgress(
      request.params.courseId,
      request.params.lessonId,
      request.body.completed,
      user.id
    );
    response.json({ saved: true });
  })
);

app.put(
  '/api/learning/courses/:courseId/lessons/:lessonId/note',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    if (typeof request.body?.note !== 'string' || request.body.note.length > 20000) {
      return response.status(400).json({ message: 'Invalid note' });
    }
    await saveLessonNote(
      request.params.courseId,
      request.params.lessonId,
      request.body.note,
      user.id
    );
    response.json({ saved: true });
  })
);

app.get(
  '/api/learning/courses/:courseId/lessons/:lessonId/versions',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({
      versions: await listLessonVersions(request.params.courseId, request.params.lessonId, user.id),
    });
  })
);

app.post(
  '/api/learning/courses/:courseId/lessons/:lessonId/versions/:version/restore',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const version = Number(request.params.version);
    if (!Number.isInteger(version) || version < 1) {
      return response.status(400).json({ message: '版本号无效' });
    }
    const lesson = await restoreLessonVersion(
      request.params.courseId,
      request.params.lessonId,
      version,
      user.id
    );
    response.json({ lesson });
  })
);

app.post(
  '/api/learning/courses/:courseId/lessons/:lessonId/regenerate',
  generationLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const instruction =
      typeof request.body?.instruction === 'string' ? request.body.instruction.trim() : '';
    if (instruction.length > 1000) {
      return response.status(400).json({ message: '重写要求不能超过 1000 字' });
    }
    const courses = await getLearningState(user.id);
    const course = courses.find((item) => item.id === request.params.courseId);
    if (!course) return response.status(404).json({ message: '课程不存在或不可见' });
    if (course.ownerId !== user.id) {
      return response.status(403).json({ message: '只有课程创建者可以重写章节' });
    }
    const lesson = course.lessons.find((item) => item.id === request.params.lessonId);
    if (!lesson) return response.status(404).json({ message: '章节不存在' });
    const config = await getModelCredentials(user.id);
    const revised = await regenerateLessonWithModel(config, course, lesson, instruction);
    const contentVersion = await updateLessonContent(course.id, lesson.id, revised, user.id);
    response.json({ lesson: { ...revised, id: lesson.id, contentVersion } });
  })
);

app.post(
  '/api/learning/courses/:courseId/reset-progress',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    await resetCourseProgress(request.params.courseId, request.body?.firstLessonId, user.id);
    response.json({ saved: true });
  })
);

app.post(
  '/api/learning/attempts',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const body = request.body || {};
    const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
    const lessonId = typeof body.lessonId === 'string' ? body.lessonId.trim() : '';
    if (!courseId || courseId.length > 100 || !lessonId || lessonId.length > 120) {
      return response.status(400).json({ message: '课程或章节标识无效' });
    }
    if (!Number.isInteger(body.itemIndex) || body.itemIndex < 0 || body.itemIndex > 30) {
      return response.status(400).json({ message: '题目序号无效' });
    }
    const selectedIndexes = Array.isArray(body.selectedIndexes)
      ? body.selectedIndexes.filter((value) => Number.isInteger(value) && value >= 0 && value <= 3)
      : null;
    if (
      !selectedIndexes?.length &&
      (!Number.isInteger(body.selectedIndex) || body.selectedIndex < 0 || body.selectedIndex > 3)
    ) {
      return response.status(400).json({ message: '选项序号无效' });
    }
    const durationMs = Number.isInteger(body.durationMs)
      ? Math.min(Math.max(body.durationMs, 0), 3600000)
      : null;
    const source = ['lesson', 'review'].includes(body.source) ? body.source : 'lesson';
    const result = await recordQuizAttempt(
      {
        courseId,
        lessonId,
        itemIndex: body.itemIndex,
        selectedIndex: body.selectedIndex,
        ...(selectedIndexes?.length ? { selectedIndexes } : {}),
        durationMs,
        source,
      },
      user.id
    );
    response.json(result);
  })
);

app.get(
  '/api/learning/reviews',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({ items: await getDueReviews(user.id) });
  })
);

app.post(
  '/api/learning/events',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const allowed = ['lesson_viewed', 'demo_played', 'review_started', 'placement_completed'];
    const type = typeof request.body?.type === 'string' ? request.body.type : '';
    if (!allowed.includes(type)) {
      return response.status(400).json({ message: '事件类型无效' });
    }
    const payload =
      request.body?.payload && typeof request.body.payload === 'object' ? request.body.payload : {};
    const serialized = JSON.stringify(payload);
    if (serialized.length > 2000) {
      return response.status(400).json({ message: '事件内容过大' });
    }
    await logLearningEvent(user.id, type, payload);
    response.status(204).end();
  })
);

app.post(
  '/api/ai/visuals/render',
  visualRenderLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    requireUser(request);
    if (!config.visualRenderEnabled) {
      return response.status(503).json({ message: '当前部署未启用视频渲染' });
    }
    const result = await renderVisual(request.body?.demo);
    response.json(result);
  })
);

app.post(
  '/api/ai/visuals/jobs',
  visualRenderLimiter,
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const demo = normalizeRenderDemo(request.body?.demo);
    const jobId = await createBackgroundJob({
      userId: user.id,
      type: 'visual',
      input: { demo },
      stage: 'rendering',
    });
    response.status(202).json({ jobId });
  })
);

app.get(
  '/api/ai/visuals/jobs/:jobId',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const job = await getGenerationJobRecord(request.params.jobId, user.id);
    if (!job || job.type !== 'visual') {
      return response.status(404).json({ message: '渲染任务不存在' });
    }
    response.json({ job });
  })
);

app.post(
  '/api/ai/visuals/jobs/:jobId/cancel',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    const job = await cancelBackgroundJob(request.params.jobId, user.id);
    if (!job || job.type !== 'visual') {
      return response.status(404).json({ message: '渲染任务不存在' });
    }
    response.json({ job });
  })
);

app.get(
  '/api/ai/visuals/assets/:name',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    requireUser(request);
    const file = visualAssetPath(request.params.name);
    if (!file) return response.status(404).json({ message: '视频不存在' });
    response.set('Cache-Control', 'private, max-age=86400, immutable');
    response.type('video/mp4');
    response.sendFile(file, (error) => {
      if (error && !response.headersSent) response.status(404).json({ message: '视频不存在' });
    });
  })
);

app.get(
  '/api/learning/effect',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({ effect: await getLearningEffect(user.id) });
  })
);

app.get(
  '/api/learning/graph',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({ graph: await getLearningGraph(user.id) });
  })
);

app.get(
  '/api/learning/analytics',
  asyncRoute(async (request, response) => {
    await authenticate(request);
    const user = requireUser(request);
    response.json({ analytics: await getLearningAnalytics(user.id) });
  })
);

app.use('/api', (_request, response) => response.status(404).json({ message: 'API not found' }));
app.use(express.static(distDirectory));
app.get('*', (_request, response) => response.sendFile(path.join(distDirectory, 'index.html')));
app.use((error, request, response, _next) => {
  const uploadError = error.name === 'MulterError';
  const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : error.status || (uploadError ? 400 : 500);
  if (status >= 500) {
    logger.error('api_request_failed', {
      requestId: request.requestId,
      message: error.message,
      stack: config.isProduction ? undefined : error.stack,
    });
  }
  response.status(status).json({
    message:
      error.code === 'LIMIT_FILE_SIZE'
        ? '文档不能超过 12 MB，请压缩或拆分后重试'
        : uploadError
          ? '文档上传失败，请只选择一个 PDF、DOC 或 DOCX 文件'
          : status >= 500 && !error.expose
            ? '服务器操作失败'
            : error.message,
  });
});

const port = config.apiPort;
const host = config.apiHost;
await initializeDatabase();
const server = app.listen(port, host, () => {
  logger.info('server_started', {
    host,
    port,
    env: config.isProduction ? 'production' : 'development',
  });
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('shutdown_started', { signal });
  const force = setTimeout(() => {
    logger.error('shutdown_timeout');
    process.exit(1);
  }, 10_000);
  force.unref();
  server.close(async () => {
    try {
      await closeDatabase();
    } finally {
      clearTimeout(force);
      logger.info('shutdown_complete');
      process.exit(0);
    }
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}
process.on('unhandledRejection', (reason) => {
  logger.error('unhandled_rejection', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
});
process.on('uncaughtException', (error) => {
  logger.error('uncaught_exception', { message: error.message, stack: error.stack });
  process.exit(1);
});
