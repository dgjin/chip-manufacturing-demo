import 'dotenv/config';
/* global process, console, fetch, setTimeout */
import mysql from 'mysql2/promise';

const API_URL = (process.env.API_URL || 'http://127.0.0.1:3002').replace(/\/$/, '');
const password = 'e2e-test-password-123';
const email = `e2e-${Date.now()}@example.com`;

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, options);
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { response, body };
}

async function cleanup() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'zhixu_app',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'zhixu_learning',
    charset: 'utf8mb4',
    timezone: 'Z',
  });
  await connection.execute('DELETE FROM learning_users WHERE email = ?', [email]);
  await connection.end();
}

const health = await request('/api/health');
if (!health.response.ok) throw new Error(`health ${health.response.status}`);
const ready = await request('/api/ready');
if (!ready.response.ok) throw new Error(`ready ${ready.response.status}`);

const registered = await request('/api/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, displayName: 'E2E 冒烟', password }),
});
if (!registered.response.ok) throw new Error(`register ${registered.response.status}`);
const cookie = (registered.response.headers.getSetCookie?.() || [])
  .map((item) => item.split(';')[0])
  .find((item) => item.startsWith('zhixu_session='));
if (!cookie) throw new Error('注册后没有 session cookie');

const started = await request('/api/ai/visuals/jobs', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: JSON.stringify({
    demo: {
      kind: 'process',
      skill: 'flow',
      style: 'technical-line',
      title: 'E2E 视频冒烟',
      caption: '验证 API、任务队列、worker 和视频资产',
      steps: [
        { title: '入队', detail: 'API 写入任务' },
        { title: '渲染', detail: 'worker 生成视频' },
      ],
    },
  }),
});
if (started.response.status !== 202) throw new Error(`enqueue ${started.response.status}`);
const jobId = started.body.jobId;
let job = null;
for (let index = 0; index < 40; index += 1) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const polled = await request(`/api/ai/visuals/jobs/${jobId}`, { headers: { Cookie: cookie } });
  job = polled.body?.job;
  if (job?.status === 'completed' || job?.status === 'failed') break;
}
if (job?.status !== 'completed') throw new Error(`job ${job?.status}: ${job?.error || ''}`);
const asset = await fetch(`${API_URL}${job.result.url}`, { headers: { Cookie: cookie } });
if (!asset.ok) throw new Error(`asset ${asset.status}`);
if (!String(asset.headers.get('content-type')).includes('video/mp4')) {
  throw new Error('asset content-type is not video/mp4');
}
console.log(
  JSON.stringify(
    {
      health: health.body.status,
      ready: ready.body.status,
      jobId,
      jobStatus: job.status,
      attempts: job.attempts,
      assetBytes: (await asset.arrayBuffer()).byteLength,
    },
    null,
    2
  )
);
await cleanup();
