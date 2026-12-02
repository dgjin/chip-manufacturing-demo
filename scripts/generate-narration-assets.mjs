// 用 edge-tts 预生成课程语音，放到 public/narration/，随静态资源一起发布。
// 用法：node scripts/generate-narration-assets.mjs [--course=<id>] [--voices=warm,sunny] [--force]
// 说明：线上没有 Python/ffmpeg，所以「真人音色」靠这一步离线生成；没预生成的章节前端会自动退回浏览器语音。
import { execFile } from 'node:child_process';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import mysql from 'mysql2/promise';
import { buildLessonScript, narrationKey, NARRATION_VOICES } from '../server/narration.js';

const execFileAsync = promisify(execFile);
const root = process.cwd();
const outDir = path.join(root, 'public', 'narration');

const args = process.argv.slice(2);
const courseFilter = args.find((arg) => arg.startsWith('--course='))?.split('=')[1];
const voiceFilter = args
  .find((arg) => arg.startsWith('--voices='))
  ?.split('=')[1]
  ?.split(',')
  .filter(Boolean);
const force = args.includes('--force');

const env = await readFile(path.join(root, '.env'), 'utf8');
const pick = (name) => env.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim();

const conn = await mysql.createConnection({
  host: pick('DB_HOST'),
  port: Number(pick('DB_PORT')),
  user: pick('DB_USER'),
  password: pick('DB_PASSWORD'),
  database: pick('DB_NAME'),
  dateStrings: true,
});

function parse(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

const sql = courseFilter
  ? 'SELECT * FROM learning_lessons WHERE course_id = ? ORDER BY position'
  : 'SELECT * FROM learning_lessons ORDER BY course_id, position';
const [lessonRows] = await conn.execute(sql, courseFilter ? [courseFilter] : []);

const voices = NARRATION_VOICES.filter((voice) => !voiceFilter || voiceFilter.includes(voice.key));

let built = 0;
let skipped = 0;
const failures = [];

await mkdir(outDir, { recursive: true });

const concurrency = Number(
  args.find((arg) => arg.startsWith('--concurrency='))?.split('=')[1] || 3
);

const tasks = [];
for (const row of lessonRows) {
  const lesson = {
    title: row.title,
    intro: row.intro,
    example: row.example,
    sections: parse(row.sections_json, []),
    keyPoints: parse(row.key_points_json, []),
  };
  const script = buildLessonScript(lesson);
  if (!script.trim()) continue;
  for (const voice of voices) {
    const key = await narrationKey(voice.key, script);
    tasks.push({
      row,
      voice,
      script,
      key,
      name: `${row.course_id}__${row.id}__${voice.key}__${key.slice(0, 8)}.mp3`,
    });
  }
}

async function exists(file) {
  try {
    const info = await stat(file);
    return info.size > 0 && !force;
  } catch {
    return false;
  }
}

async function synthesize(task) {
  const target = path.join(outDir, task.name);
  const textFile = path.join(os.tmpdir(), `narration-${task.key.slice(0, 12)}.txt`);
  await writeFile(textFile, task.script, 'utf8');

  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await execFileAsync(
        'python3',
        [
          '-m',
          'edge_tts',
          '--voice',
          task.voice.voice,
          '--rate=-5%',
          '--file',
          textFile,
          '--write-media',
          target,
        ],
        { timeout: 300000, maxBuffer: 1024 * 1024 }
      );
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 3000));
    }
  }
  await unlink(textFile).catch(() => {});
  if (lastError) {
    failures.push(`${task.row.course_id} / ${task.row.id} / ${task.voice.key}`);
    console.warn(`✗ ${task.row.title.slice(0, 20)} · ${task.voice.label} 失败，已跳过`);
    return;
  }
  const { size } = await stat(target);
  built += 1;
  console.log(
    `✓ ${task.row.title.slice(0, 20)} · ${task.voice.label} · ${(size / 1024 / 1024).toFixed(1)}MB`
  );
}

let cursor = 0;
async function worker() {
  while (cursor < tasks.length) {
    const task = tasks[cursor];
    cursor += 1;
    const target = path.join(outDir, task.name);
    if (await exists(target)) {
      skipped += 1;
      continue;
    }
    await synthesize(task);
  }
}

await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));

console.log(`完成：新生成 ${built} 个音频，跳过 ${skipped} 个已存在的`);
if (failures.length) {
  console.log(`失败 ${failures.length} 个，可重跑本脚本补齐：`);
  failures.forEach((item) => console.log(`  - ${item}`));
}

await conn.end();
