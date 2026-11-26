const startedAt = Date.now();
export const metrics = {
  httpRequests: 0,
  httpErrors: 0,
  generationJobsStarted: 0,
  generationJobsFailed: 0,
  visualRenders: 0,
};

export function recordHttp(status) {
  metrics.httpRequests += 1;
  if (status >= 500) metrics.httpErrors += 1;
}

export function metricsSnapshot() {
  return {
    ...metrics,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
  };
}
