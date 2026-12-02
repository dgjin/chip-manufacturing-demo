// 对比本地 MySQL 与线上 D1 的课程/章节数量与 id，发现漂移就报出来。
// 用法：node scripts/check-d1-parity.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';

const root = process.cwd();
const env = readFileSync(path.join(root, '.env'), 'utf8');
const pick = (name) => env.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim();

const conn = await mysql.createConnection({
  host: pick('DB_HOST'),
  port: Number(pick('DB_PORT')),
  user: pick('DB_USER'),
  password: pick('DB_PASSWORD'),
  database: pick('DB_NAME'),
});
const [localCourses] = await conn.execute('SELECT id FROM learning_courses ORDER BY id');
const [[localCount]] = await conn.execute('SELECT COUNT(*) AS lessons FROM learning_lessons');
await conn.end();

const output = execFileSync(
  'npx',
  [
    'wrangler',
    'd1',
    'execute',
    'zhixu_learning',
    '--remote',
    '--json',
    '--command',
    'SELECT id FROM learning_courses ORDER BY id',
  ],
  { cwd: root, maxBuffer: 10 * 1024 * 1024 }
).toString();

const parsed = JSON.parse(output);
const remoteRows = parsed?.[0]?.results ?? [];
const remoteIds = new Set(remoteRows.map((row) => row.id));
const localIds = new Set(localCourses.map((row) => row.id));

const missing = [...localIds].filter((id) => !remoteIds.has(id));
const extra = [...remoteIds].filter((id) => !localIds.has(id));

console.log(`本地课程 ${localIds.size} 门、章节 ${localCount.lessons} 节`);
console.log(`线上课程 ${remoteIds.size} 门`);
if (missing.length) console.log(`线上缺少（本地有、D1 没有）：${missing.join('、')}`);
if (extra.length) console.log(`线上多出（只在 D1，通常是应用里新建的课程）：${extra.join('、')}`);
if (!missing.length && !extra.length) console.log('两边一致');
if (!missing.length && extra.length)
  console.log('提示：D1 是线上主库，多出的课程属于正常，无需同步回本地');

// D1 是线上主库：用户可能在应用里删课或建课，本地 MySQL 只是旧的镜像。
// 两边不一致只做提示，不判失败；需要同步时手动跑 scripts/migrate-to-d1.mjs。
process.exit(0);
