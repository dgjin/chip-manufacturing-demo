import { hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { logger } from './logger.js';
import {
  claimNextJob,
  closeDatabase,
  completeJob,
  failJob,
  getModelCredentials,
  getUserProfile,
  heartbeatJob,
  initializeDatabase,
  isJobCancelled,
  markJobCancelled,
  updateGenerationJobRecord,
} from './db.js';
import { generateCourse, refineCourse } from './ai.js';
import { collectResearch } from './webResearch.js';
import { renderVisual } from './visualRender.js';

const workerId = `${hostname()}-${process.pid}-${randomUUID().slice(0, 8)}`;
const WORKER_TYPES = (process.env.WORKER_TYPES || 'generation,refinement,visual')
  .split(',')
  .map((type) => type.trim())
  .filter(Boolean);
const POLL_MS = Number(process.env.WORKER_POLL_MS || 1500);
const LEASE_MS = Number(process.env.WORKER_LEASE_MS || 10 * 60 * 1000);
const HEARTBEAT_MS = 30_000;
let stopping = false;
let currentController = null;
let currentJobId = null;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryable(error) {
  if (!error) return true;
  if (typeof error.status === 'number') return error.status >= 500;
  return true;
}

// 技术/工艺类且用户允许联网时，先检索公开资料；检索不到就让任务失败，不凭空生成。
async function prepareGenerationInput(job) {
  const input = job.input || {};
  if (!input.allowWebResearch || input.sourceDocument) return input;
  await updateGenerationJobRecord(job.id, {
    status: 'running',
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

async function processJob(job) {
  const controller = new AbortController();
  currentController = controller;
  currentJobId = job.id;
  const cancelTimer = setInterval(() => {
    void isJobCancelled(job.id)
      .then((cancelled) => {
        if (cancelled) controller.abort();
      })
      .catch(() => {});
  }, 2000);
  const heartbeat = setInterval(() => {
    void heartbeatJob(job.id, workerId, LEASE_MS).catch((error) => {
      logger.warn('worker_heartbeat_failed', { jobId: job.id, message: error.message });
    });
  }, HEARTBEAT_MS);
  try {
    const user = await getUserProfile(job.userId);
    if (!user) throw Object.assign(new Error('任务用户不存在'), { status: 400 });
    if (job.type === 'generation') {
      const modelConfig = await getModelCredentials(job.userId);
      const input = await prepareGenerationInput(job);
      const course = await generateCourse(modelConfig, input, user, {
        signal: controller.signal,
        onProgress: (progress) => {
          void updateGenerationJobRecord(job.id, {
            status: 'running',
            stage: progress.stage,
            completed: progress.completed,
            total: progress.total,
          }).catch(() => {});
        },
      });
      await completeJob(job.id, workerId, {
        course,
        total: course.lessons.length,
      });
      return { kind: 'course', lessons: course.lessons.length };
    }
    if (job.type === 'refinement') {
      const modelConfig = await getModelCredentials(job.userId);
      const course = await refineCourse(
        modelConfig,
        job.input.course,
        job.input.instruction,
        job.input.lessonIds,
        {
          signal: controller.signal,
          onProgress: (progress) => {
            void updateGenerationJobRecord(job.id, {
              status: 'running',
              stage: progress.stage,
              completed: progress.completed,
              total: progress.total,
            }).catch(() => {});
          },
        }
      );
      await completeJob(job.id, workerId, {
        course,
        total: job.input.lessonIds.length,
      });
      return { kind: 'refinement', lessons: job.input.lessonIds.length };
    }
    if (job.type === 'visual') {
      if (!config.visualRenderEnabled) {
        throw Object.assign(new Error('当前部署未启用视频渲染'), { status: 400 });
      }
      const result = await renderVisual(job.input.demo);
      await completeJob(job.id, workerId, { result, total: 1 });
      return { kind: 'visual', cached: result.cached };
    }
    throw Object.assign(new Error(`未知任务类型：${job.type}`), { status: 400 });
  } catch (error) {
    if (controller.signal.aborted || error?.name === 'AbortError') {
      if (stopping && !(await isJobCancelled(job.id))) {
        await failJob(job.id, workerId, 'worker shutting down', { retryable: true });
        logger.info('job_requeued_for_shutdown', { jobId: job.id, workerId });
        return { kind: 'requeued' };
      }
      await markJobCancelled(job.id, workerId);
      logger.info('job_cancelled', { jobId: job.id, workerId });
      return { kind: 'cancelled' };
    }
    const message = error?.expose && error?.message ? error.message : '任务执行失败';
    await failJob(job.id, workerId, message, { retryable: retryable(error) });
    logger.error('job_failed', {
      jobId: job.id,
      workerId,
      attempts: job.attempts,
      retryable: retryable(error),
      message,
    });
    return { kind: 'failed' };
  } finally {
    clearInterval(cancelTimer);
    clearInterval(heartbeat);
    currentController = null;
    currentJobId = null;
  }
}

async function main() {
  await initializeDatabase();
  logger.info('worker_started', { workerId, leaseMs: LEASE_MS, types: WORKER_TYPES });
  while (!stopping) {
    let job;
    try {
      job = await claimNextJob(workerId, LEASE_MS, WORKER_TYPES);
    } catch (error) {
      logger.error('worker_claim_failed', { message: error.message });
      await sleep(POLL_MS);
      continue;
    }
    if (!job) {
      await sleep(POLL_MS);
      continue;
    }
    logger.info('job_claimed', { jobId: job.id, type: job.type, attempts: job.attempts });
    let result;
    try {
      result = await processJob(job);
    } catch (error) {
      logger.error('job_processor_crashed', { jobId: job.id, message: error.message });
      await failJob(job.id, workerId, '任务处理器异常', { retryable: true }).catch(() => {});
      result = { kind: 'failed' };
    }
    logger.info('job_finished', { jobId: job.id, type: job.type, ...result });
  }
}

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info('worker_shutdown_started', { signal, currentJobId });
  if (currentController) currentController.abort();
  for (let i = 0; i < 40 && currentJobId; i += 1) await sleep(250);
  await closeDatabase();
  logger.info('worker_shutdown_complete');
  process.exit(0);
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}
process.on('unhandledRejection', (reason) => {
  logger.error('worker_unhandled_rejection', {
    message: reason instanceof Error ? reason.message : String(reason),
  });
});
process.on('uncaughtException', (error) => {
  logger.error('worker_uncaught_exception', { message: error.message, stack: error.stack });
  process.exit(1);
});

await main();
