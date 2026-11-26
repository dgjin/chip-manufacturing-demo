/* global process, console, fetch, performance */
const API_URL = (process.env.API_URL || 'http://127.0.0.1:3002').replace(/\/$/, '');
const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY || 20);
const REQUESTS = Number(process.env.LOAD_REQUESTS || 200);
const PATH = process.env.LOAD_PATH || '/api/health';

const durations = [];
let errors = 0;

async function worker() {
  while (true) {
    const index = durations.length + errors;
    if (index >= REQUESTS) return;
    const started = performance.now();
    try {
      const response = await fetch(`${API_URL}${PATH}`);
      await response.arrayBuffer();
      if (!response.ok) errors += 1;
      durations.push(performance.now() - started);
    } catch {
      errors += 1;
      durations.push(performance.now() - started);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
durations.sort((a, b) => a - b);
const percentile = (value) =>
  durations[Math.min(durations.length - 1, Math.floor(durations.length * value))];
console.log(
  JSON.stringify(
    {
      url: `${API_URL}${PATH}`,
      concurrency: CONCURRENCY,
      requests: REQUESTS,
      errors,
      p50Ms: Math.round(percentile(0.5)),
      p95Ms: Math.round(percentile(0.95)),
      maxMs: Math.round(durations[durations.length - 1]),
    },
    null,
    2
  )
);
if (errors) process.exitCode = 1;
