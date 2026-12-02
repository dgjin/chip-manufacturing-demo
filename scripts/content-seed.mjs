// 精编课程包入库：先按 server/courseQuality.js 校验，通过后写入本地 MySQL 与线上 D1。
//   node scripts/content-seed.mjs                 # 两门课，两个库
//   node scripts/content-seed.mjs --course=hengmei   # 只处理一门（按 id 片段匹配）
//   node scripts/content-seed.mjs --mysql|--d1    # 只写某一个库
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { curatedCourses } from '../content/courses/index.mjs';
import { auditCourse } from '../server/courseQuality.js';

const root = process.cwd();
const args = process.argv.slice(2);
const onlyMysql = args.includes('--mysql');
const onlyD1 = args.includes('--d1');
const filter = args.find((arg) => arg.startsWith('--course='))?.split('=')[1];
const ownerId = 'c6e7dc94-fff3-4615-81dd-344909aea2e4';
const nowDate = new Date();
const iso = nowDate.toISOString();

const envText = readFileSync(path.join(root, '.env'), 'utf8');
const pick = (name) => envText.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1]?.trim();

function sqlValue(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function toD1Sql(course, lessons) {
  const lines = ['PRAGMA foreign_keys = OFF;'];
  lines.push(
    `INSERT OR REPLACE INTO learning_courses
      (id, owner_id, visibility, title, topic, category, description, difficulty, accent, icon,
       source, prompt, provenance_json, last_lesson_id, favorite, created_at, updated_at)
     VALUES (${[
       course.id,
       ownerId,
       'private',
       course.title,
       course.topic,
       course.category,
       course.description,
       course.difficulty,
       course.accent,
       course.icon,
       course.source,
       course.prompt,
       JSON.stringify(course.provenance),
       null,
       0,
       iso,
       iso,
     ]
       .map(sqlValue)
       .join(', ')});`
  );
  for (const [index, lesson] of lessons.entries()) {
    lines.push(
      `INSERT OR REPLACE INTO learning_lessons
        (id, course_id, position, content_version, title, duration, type, intro, example,
         sections_json, key_points_json, quiz_json, quiz_items_json, objectives_json,
         citations_json, media_json, demos_json, simulation_json)
       VALUES (${[
         lesson.id,
         course.id,
         index,
         1,
         lesson.title,
         lesson.duration,
         lesson.type,
         lesson.intro,
         lesson.example,
         JSON.stringify(lesson.sections),
         JSON.stringify(lesson.keyPoints),
         JSON.stringify(lesson.quizItems[0]),
         JSON.stringify(lesson.quizItems),
         JSON.stringify(lesson.objectives),
         JSON.stringify(lesson.citations),
         null,
         JSON.stringify(lesson.demos),
         lesson.simulation ? JSON.stringify(lesson.simulation) : null,
       ]
         .map(sqlValue)
         .join(', ')});`
    );
  }
  lines.push('PRAGMA foreign_keys = ON;');
  return lines.join('\n');
}

const targets = filter
  ? curatedCourses.filter((item) => item.course.id.includes(filter))
  : curatedCourses;
if (!targets.length) {
  console.error(`没有匹配的课程：${filter}`);
  process.exit(1);
}

let failed = false;
for (const { course, lessons } of targets) {
  const audit = auditCourse({ ...course, lessons }, { hasSource: true });
  console.log(`\n《${course.title}》${lessons.length} 节`);
  if (audit.blocking.length) {
    failed = true;
    console.error('  结构问题：');
    audit.blocking.forEach((issue) => console.error(`   ✗ ${issue}`));
    continue;
  }
  console.log(`  结构检查通过（风格提示 ${audit.style.length} 条）`);
  audit.style.forEach((issue) => console.log(`   · ${issue}`));

  if (!onlyD1) {
    const conn = await mysql.createConnection({
      host: pick('DB_HOST'),
      port: Number(pick('DB_PORT')),
      user: pick('DB_USER'),
      password: pick('DB_PASSWORD'),
      database: pick('DB_NAME'),
    });
    await conn.execute('DELETE FROM learning_courses WHERE id = ?', [course.id]);
    await conn.execute(
      `INSERT INTO learning_courses
        (id, owner_id, visibility, title, topic, category, description, difficulty, accent, icon,
         source, prompt, provenance_json, last_lesson_id, favorite, created_at, updated_at)
       VALUES (?, ?, 'private', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        course.id,
        ownerId,
        course.title,
        course.topic,
        course.category,
        course.description,
        course.difficulty,
        course.accent,
        course.icon,
        course.source,
        course.prompt,
        JSON.stringify(course.provenance),
        nowDate,
        nowDate,
      ]
    );
    for (const [index, lesson] of lessons.entries()) {
      await conn.execute(
        `INSERT INTO learning_lessons
          (id, course_id, position, title, duration, type, intro, example, sections_json,
           key_points_json, quiz_json, quiz_items_json, objectives_json, citations_json,
           media_json, demos_json, simulation_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
        [
          lesson.id,
          course.id,
          index,
          lesson.title,
          lesson.duration,
          lesson.type,
          lesson.intro,
          lesson.example,
          JSON.stringify(lesson.sections),
          JSON.stringify(lesson.keyPoints),
          JSON.stringify(lesson.quizItems[0]),
          JSON.stringify(lesson.quizItems),
          JSON.stringify(lesson.objectives),
          JSON.stringify(lesson.citations),
          lesson.simulation ? JSON.stringify(lesson.simulation) : null,
          JSON.stringify(lesson.demos),
        ]
      );
    }
    console.log('  MySQL：已写入');
    await conn.end();
  }

  if (!onlyMysql) {
    mkdirSync(path.join(root, 'worker', 'seed'), { recursive: true });
    const file = path.join(root, 'worker', 'seed', `${course.id}.sql`);
    writeFileSync(file, `${toD1Sql(course, lessons)}\n`);
    execFileSync(
      'npx',
      ['wrangler', 'd1', 'execute', 'zhixu_learning', '--remote', `--file=${file}`],
      { stdio: 'inherit', cwd: root }
    );
    console.log('  D1：已写入');
  }
}

process.exit(failed ? 1 : 0);
