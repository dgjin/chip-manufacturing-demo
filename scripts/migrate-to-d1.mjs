// 把 MySQL 里的学习数据搬到 D1（本地或远端），并按 Worker 的密钥重加密模型密钥。
// 用法：node scripts/migrate-to-d1.mjs [--remote]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { decryptApiKey as decryptWithLocalKey } from '../server/modelConfig.js';
import { encryptApiKey } from '../worker/src/secrets.js';

const remote = process.argv.includes('--remote');
const root = process.cwd();
const envText = readFileSync(path.join(root, '.env'), 'utf8');
const pick = (name) => envText.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim();
const secretText = readFileSync(path.join(root, '.dev.vars'), 'utf8');
const AI_CONFIG_SECRET = secretText.match(/^AI_CONFIG_SECRET=(.*)$/m)?.[1]?.trim();
if (!AI_CONFIG_SECRET) throw new Error('.dev.vars 缺少 AI_CONFIG_SECRET');

const conn = await mysql.createConnection({
  host: pick('DB_HOST'),
  port: Number(pick('DB_PORT')),
  user: pick('DB_USER'),
  password: pick('DB_PASSWORD'),
  database: pick('DB_NAME'),
  dateStrings: true,
});

const iso = (value) => (value ? new Date(`${value}Z`).toISOString() : null);
function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'object') return sqlValue(JSON.stringify(value));
  return `'${String(value).replace(/'/g, "''")}'`;
}
function insertStatements(table, columns, rows) {
  return rows.map((row) => {
    const values = columns.map((column) => sqlValue(row[column]));
    return `INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${values.join(', ')});`;
  });
}

const statements = ['PRAGMA foreign_keys = OFF;'];

const users = await conn.execute('SELECT * FROM learning_users');
statements.push(
  ...insertStatements(
    'learning_users',
    ['id', 'email', 'display_name', 'password_hash', 'created_at', 'updated_at'],
    users[0].map((row) => ({
      ...row,
      created_at: iso(row.created_at),
      updated_at: iso(row.updated_at),
    }))
  )
);

const sessions = await conn.execute('SELECT * FROM learning_sessions WHERE expires_at > NOW()');
statements.push(
  ...insertStatements(
    'learning_sessions',
    ['token_hash', 'user_id', 'expires_at', 'created_at'],
    sessions[0].map((row) => ({
      ...row,
      expires_at: iso(row.expires_at),
      created_at: iso(row.created_at),
    }))
  )
);

const configs = await conn.execute('SELECT * FROM learning_model_configs');
statements.push(
  ...insertStatements(
    'learning_model_configs',
    ['user_id', 'base_url', 'model', 'api_key_ciphertext', 'created_at', 'updated_at'],
    configs[0].map((row) => {
      const plain = decryptWithLocalKey(row.api_key_ciphertext);
      return {
        ...row,
        api_key_ciphertext: encryptApiKey(plain, AI_CONFIG_SECRET),
        created_at: iso(row.created_at),
        updated_at: iso(row.updated_at),
      };
    })
  )
);

const courses = await conn.execute('SELECT * FROM learning_courses');
statements.push(
  ...insertStatements(
    'learning_courses',
    [
      'id',
      'owner_id',
      'visibility',
      'title',
      'topic',
      'category',
      'description',
      'difficulty',
      'accent',
      'icon',
      'source',
      'prompt',
      'provenance_json',
      'last_lesson_id',
      'favorite',
      'created_at',
      'updated_at',
    ],
    courses[0].map((row) => ({
      ...row,
      provenance_json: row.provenance_json ? JSON.stringify(row.provenance_json) : null,
      favorite: row.favorite ? 1 : 0,
      created_at: iso(row.created_at),
      updated_at: iso(row.updated_at),
    }))
  )
);

const lessons = await conn.execute('SELECT * FROM learning_lessons');
statements.push(
  ...insertStatements(
    'learning_lessons',
    [
      'id',
      'course_id',
      'position',
      'content_version',
      'title',
      'duration',
      'type',
      'intro',
      'example',
      'sections_json',
      'key_points_json',
      'quiz_json',
      'quiz_items_json',
      'objectives_json',
      'citations_json',
      'media_json',
      'demos_json',
    ],
    lessons[0].map((row) => ({
      ...row,
      sections_json: JSON.stringify(row.sections_json),
      key_points_json: JSON.stringify(row.key_points_json),
      quiz_json: JSON.stringify(row.quiz_json),
      quiz_items_json: row.quiz_items_json ? JSON.stringify(row.quiz_items_json) : null,
      objectives_json: row.objectives_json ? JSON.stringify(row.objectives_json) : null,
      citations_json: row.citations_json ? JSON.stringify(row.citations_json) : null,
      media_json: row.media_json ? JSON.stringify(row.media_json) : null,
      demos_json: row.demos_json ? JSON.stringify(row.demos_json) : null,
    }))
  )
);

const [prefs, progress, notes] = await Promise.all([
  conn.execute('SELECT * FROM learning_course_preferences'),
  conn.execute('SELECT * FROM learning_lesson_progress'),
  conn.execute('SELECT * FROM learning_lesson_notes'),
]);
statements.push(
  ...insertStatements(
    'learning_course_preferences',
    ['user_id', 'course_id', 'favorite', 'last_lesson_id', 'updated_at'],
    prefs[0].map((row) => ({
      ...row,
      favorite: row.favorite ? 1 : 0,
      updated_at: iso(row.updated_at),
    }))
  ),
  ...insertStatements(
    'learning_lesson_progress',
    ['user_id', 'course_id', 'lesson_id', 'completed_at'],
    progress[0].map((row) => ({ ...row, completed_at: iso(row.completed_at) }))
  ),
  ...insertStatements(
    'learning_lesson_notes',
    ['user_id', 'course_id', 'lesson_id', 'note', 'updated_at'],
    notes[0].map((row) => ({ ...row, updated_at: iso(row.updated_at) }))
  )
);

const [attempts, reviews, versions, events] = await Promise.all([
  conn.execute('SELECT * FROM learning_quiz_attempts'),
  conn.execute('SELECT * FROM learning_review_items'),
  conn.execute('SELECT * FROM learning_lesson_versions'),
  conn.execute('SELECT * FROM learning_events ORDER BY id LIMIT 500'),
]);
statements.push(
  ...insertStatements(
    'learning_quiz_attempts',
    [
      'id',
      'user_id',
      'course_id',
      'lesson_id',
      'item_index',
      'selected_index',
      'correct',
      'duration_ms',
      'created_at',
    ],
    attempts[0].map((row) => ({
      ...row,
      correct: row.correct ? 1 : 0,
      created_at: iso(row.created_at),
    }))
  ),
  ...insertStatements(
    'learning_review_items',
    [
      'user_id',
      'course_id',
      'lesson_id',
      'item_index',
      'box',
      'due_at',
      'last_result',
      'updated_at',
      'stability',
      'difficulty',
      'reps',
      'lapses',
      'state',
      'scheduled_days',
      'last_review',
    ],
    reviews[0].map((row) => ({
      ...row,
      last_result: row.last_result === null ? null : row.last_result ? 1 : 0,
      due_at: iso(row.due_at),
      updated_at: iso(row.updated_at),
      last_review: iso(row.last_review),
    }))
  ),
  ...insertStatements(
    'learning_lesson_versions',
    [
      'id',
      'course_id',
      'lesson_id',
      'version',
      'title',
      'duration',
      'type',
      'intro',
      'example',
      'sections_json',
      'key_points_json',
      'quiz_json',
      'quiz_items_json',
      'objectives_json',
      'citations_json',
      'media_json',
      'demos_json',
      'created_by',
      'created_at',
    ],
    versions[0].map((row) => ({
      ...row,
      sections_json: JSON.stringify(row.sections_json),
      key_points_json: JSON.stringify(row.key_points_json),
      quiz_json: JSON.stringify(row.quiz_json),
      quiz_items_json: row.quiz_items_json ? JSON.stringify(row.quiz_items_json) : null,
      objectives_json: row.objectives_json ? JSON.stringify(row.objectives_json) : null,
      citations_json: row.citations_json ? JSON.stringify(row.citations_json) : null,
      media_json: row.media_json ? JSON.stringify(row.media_json) : null,
      demos_json: row.demos_json ? JSON.stringify(row.demos_json) : null,
      created_at: iso(row.created_at),
    }))
  ),
  ...insertStatements(
    'learning_events',
    ['id', 'user_id', 'event_type', 'payload_json', 'created_at'],
    events[0].map((row) => ({
      ...row,
      payload_json: row.payload_json ? JSON.stringify(row.payload_json) : null,
      created_at: iso(row.created_at),
    }))
  )
);

// 只重放结束时间在未来的会话，避免覆盖 Worker 自己写入的排队任务
const jobs = await conn.execute(
  "SELECT * FROM learning_generation_jobs WHERE status IN ('queued','running') AND created_at > NOW() - INTERVAL 1 DAY"
);
statements.push(
  ...insertStatements(
    'learning_generation_jobs',
    [
      'id',
      'user_id',
      'type',
      'status',
      'stage',
      'completed',
      'total',
      'course_json',
      'input_json',
      'result_json',
      'error',
      'attempts',
      'max_attempts',
      'cancel_requested',
      'lease_until',
      'worker_id',
      'next_run_at',
      'heartbeat_at',
      'created_at',
      'updated_at',
    ],
    jobs[0].map((row) => ({
      ...row,
      course_json: row.course_json ? JSON.stringify(row.course_json) : null,
      input_json: row.input_json ? JSON.stringify(row.input_json) : null,
      result_json: row.result_json ? JSON.stringify(row.result_json) : null,
      cancel_requested: row.cancel_requested ? 1 : 0,
      lease_until: iso(row.lease_until),
      next_run_at: iso(row.next_run_at),
      heartbeat_at: iso(row.heartbeat_at),
      created_at: iso(row.created_at),
      updated_at: iso(row.updated_at),
    }))
  )
);

statements.push('PRAGMA foreign_keys = ON;');
mkdirSync(path.join(root, 'worker/seed'), { recursive: true });
const target = path.join(root, 'worker/seed/data.sql');
writeFileSync(target, `${statements.join('\n')}\n`);

console.log(
  `导出 ${target}：users ${users[0].length}、courses ${courses[0].length}、lessons ${lessons[0].length}、attempts ${attempts[0].length}、events ${events[0].length}`
);

const args = [
  'wrangler',
  'd1',
  'execute',
  'zhixu_learning',
  remote ? '--remote' : '--local',
  `--file=${target}`,
];
execFileSync('npx', args, { stdio: 'inherit', cwd: root });
await conn.end();
