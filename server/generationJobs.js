import { randomUUID } from 'node:crypto';

const jobs = new Map();
const JOB_TTL_MS = 30 * 60 * 1000;

function prune() {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (job.status !== 'running' && now - job.updatedAt > JOB_TTL_MS) jobs.delete(id);
  }
  if (jobs.size <= 80) return;
  const finished = [...jobs.values()]
    .filter((job) => job.status !== 'running')
    .sort((a, b) => a.updatedAt - b.updatedAt);
  for (const job of finished.slice(0, jobs.size - 80)) jobs.delete(job.id);
}

function publicJob(job) {
  return {
    id: job.id,
    status: job.status,
    stage: job.stage,
    completed: job.completed,
    total: job.total,
    ...(job.error ? { error: job.error } : {}),
    ...(job.course ? { course: job.course } : {}),
  };
}

export function createGenerationJob(userId) {
  prune();
  const job = {
    id: randomUUID(),
    userId,
    status: 'queued',
    stage: 'outline',
    completed: 0,
    total: 0,
    course: null,
    error: null,
    cancelled: false,
    controller: new AbortController(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  jobs.set(job.id, job);
  return publicJob(job);
}

export function getGenerationJob(jobId, userId) {
  prune();
  const job = jobs.get(jobId);
  if (!job || job.userId !== userId) return null;
  return publicJob(job);
}

export function cancelGenerationJob(jobId, userId) {
  const job = jobs.get(jobId);
  if (!job || job.userId !== userId) return null;
  if (job.status === 'completed' || job.status === 'failed') return publicJob(job);
  job.cancelled = true;
  job.status = 'cancelled';
  job.updatedAt = Date.now();
  job.controller.abort();
  return publicJob(job);
}

export async function runGenerationJob(jobId, runner, onFinish, onProgressUpdate) {
  const job = jobs.get(jobId);
  if (!job) return;
  job.status = 'running';
  job.updatedAt = Date.now();
  try {
    const course = await runner({
      signal: job.controller.signal,
      onProgress: (progress) => {
        if (job.cancelled) return;
        if (progress.stage) job.stage = progress.stage;
        if (Number.isInteger(progress.completed)) job.completed = progress.completed;
        if (Number.isInteger(progress.total)) job.total = progress.total;
        job.updatedAt = Date.now();
        onProgressUpdate?.(publicJob(job));
      },
    });
    if (job.cancelled) {
      job.status = 'cancelled';
      return;
    }
    job.course = course;
    job.status = 'completed';
    job.stage = 'done';
    job.total = job.total || course?.lessons?.length || 0;
    job.completed = job.total;
    job.updatedAt = Date.now();
  } catch (error) {
    if (job.cancelled || error?.name === 'AbortError') {
      job.status = 'cancelled';
    } else {
      job.status = 'failed';
      job.error = error?.expose && error?.message ? error.message : '课程生成失败，请重试';
    }
    job.updatedAt = Date.now();
  } finally {
    if (onFinish) {
      try {
        onFinish(publicJob(job));
      } catch (error) {
        console.error('Generation job finish hook failed:', error.message);
      }
    }
  }
}
