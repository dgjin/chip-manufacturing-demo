import { describe, expect, it } from 'vitest';
import {
  cancelGenerationJob,
  createGenerationJob,
  getGenerationJob,
  runGenerationJob,
} from './generationJobs.js';

describe('generation jobs', () => {
  it('tracks progress and stores the completed course', async () => {
    const owner = `owner-${Math.random()}`;
    const job = createGenerationJob(owner);
    await runGenerationJob(job.id, async ({ onProgress }) => {
      onProgress({ stage: 'lessons', completed: 0, total: 2 });
      onProgress({ stage: 'lessons', completed: 1, total: 2 });
      onProgress({ stage: 'lessons', completed: 2, total: 2 });
      return { id: 'course-1', lessons: [{}, {}] };
    });
    const result = getGenerationJob(job.id, owner);
    expect(result.status).toBe('completed');
    expect(result.stage).toBe('done');
    expect(result.completed).toBe(2);
    expect(result.course?.id).toBe('course-1');
  });

  it('does not expose a job to another user', async () => {
    const owner = `owner-${Math.random()}`;
    const job = createGenerationJob(owner);
    expect(getGenerationJob(job.id, 'someone-else')).toBeNull();
    expect(cancelGenerationJob(job.id, 'someone-else')).toBeNull();
  });

  it('marks a cancelled job and aborts the runner', async () => {
    const owner = `owner-${Math.random()}`;
    const job = createGenerationJob(owner);
    const running = runGenerationJob(
      job.id,
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        })
    );
    cancelGenerationJob(job.id, owner);
    await running;
    expect(getGenerationJob(job.id, owner)?.status).toBe('cancelled');
  });

  it('keeps a user-facing error when the runner fails', async () => {
    const owner = `owner-${Math.random()}`;
    const job = createGenerationJob(owner);
    await runGenerationJob(job.id, async () => {
      throw Object.assign(new Error('模型额度不足'), { expose: true });
    });
    const result = getGenerationJob(job.id, owner);
    expect(result.status).toBe('failed');
    expect(result.error).toBe('模型额度不足');
  });
});

describe('generation job finish hook', () => {
  it('reports the final status to the caller', async () => {
    const owner = `owner-${Math.random()}`;
    const job = createGenerationJob(owner);
    let finished = null;
    await runGenerationJob(
      job.id,
      async () => ({ id: 'course-finish', lessons: [{}] }),
      (value) => {
        finished = value;
      }
    );
    expect(finished?.status).toBe('completed');
    expect(finished?.course?.id).toBe('course-finish');
  });
});
