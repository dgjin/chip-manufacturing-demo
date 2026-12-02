// 清理语音目录里「内容已变」的孤儿文件。
//   node scripts/narration-prune.mjs            # 只打印
//   node scripts/narration-prune.mjs --apply    # 真删
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { buildLessonScript, narrationKey, NARRATION_VOICES } from '../server/narration.js';

const root = process.cwd();
const apply = process.argv.includes('--apply');
const dir = path.join(root, 'public', 'narration');

const env = readFileSync(path.join(root, '.env'), 'utf8');
const pick = (name) => env.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim();

const conn = await mysql.createConnection({
  host: pick('DB_HOST'),
  port: Number(pick('DB_PORT')),
  user: pick('DB_USER'),
  password: pick('DB_PASSWORD'),
  database: pick('DB_NAME'),
  dateStrings: true,
});

const [rows] = await conn.execute('SELECT * FROM learning_lessons');
const parse = (value, fallback) => {
  if (typeof value !== 'string') return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const valid = new Set();
for (const row of rows) {
  const script = buildLessonScript({
    title: row.title,
    intro: row.intro,
    example: row.example,
    sections: parse(row.sections_json, []),
    keyPoints: parse(row.key_points_json, []),
  });
  for (const voice of NARRATION_VOICES) {
    const key = await narrationKey(voice.key, script);
    valid.add(`${row.course_id}__${row.id}__${voice.key}__${key.slice(0, 8)}.mp3`);
  }
}
await conn.end();

const voicePattern = new RegExp(`__(${NARRATION_VOICES.map((v) => v.key).join('|')})__`);
const orphans = readdirSync(dir).filter((name) => voicePattern.test(name) && !valid.has(name));

console.log(`有效音频 ${valid.size} 个，孤儿 ${orphans.length} 个`);
orphans.slice(0, 20).forEach((name) => console.log(`  - ${name}`));
if (orphans.length > 20) console.log(`  … 还有 ${orphans.length - 20} 个`);
if (!apply) {
  console.log('未删除。确认无误后加 --apply 重跑。');
  process.exit(0);
}
for (const name of orphans) unlinkSync(path.join(dir, name));
console.log(`已删除 ${orphans.length} 个孤儿文件`);
