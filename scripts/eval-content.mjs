/* global process, console */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeDatabase, getLearningState, closeDatabase } from '../server/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const goldenSet = JSON.parse(readFileSync(path.join(here, 'golden-set.json'), 'utf8'));
const technicalPattern =
  /制造|工艺|材料|半导体|芯片|晶圆|偏光片|显示|电池|化工|医药|医疗|法律|金融|设备|参数|标准|检测|工程|算法/i;
const userId = process.argv[2] || process.env.EVAL_USER_ID || null;

await initializeDatabase();
const courses = (await getLearningState(userId)).filter((course) => course.source === 'generated');
const report = courses.map((course) => {
  const issues = [];
  if (
    technicalPattern.test(`${course.topic} ${course.category}`) &&
    course.provenance?.grounded !== true
  ) {
    issues.push('技术/工艺课程没有外部来源，不能作为参数或标准依据');
  }
  let lessonsWithObjectives = 0;
  let lessonsWithQuizBank = 0;
  let lessonsWithDemos = 0;
  let lessonsWithCitations = 0;
  for (const lesson of course.lessons) {
    if (!Array.isArray(lesson.objectives) || lesson.objectives.length < 2) {
      issues.push(`「${lesson.title}」缺少 2 条以上学习目标`);
    } else {
      lessonsWithObjectives += 1;
    }
    if (!Array.isArray(lesson.quizItems) || lesson.quizItems.length < 3) {
      issues.push(`「${lesson.title}」测验少于 3 道`);
    } else {
      lessonsWithQuizBank += 1;
      const questions = lesson.quizItems.map((item) => item.question);
      if (new Set(questions).size !== questions.length) {
        issues.push(`「${lesson.title}」有重复题目`);
      }
    }
    if (!Array.isArray(lesson.demos) || lesson.demos.length < 2) {
      issues.push(`「${lesson.title}」缺少原理/生产过程演示`);
    } else {
      lessonsWithDemos += 1;
    }
    if (course.provenance?.sourceName && !lesson.citations?.length) {
      issues.push(`「${lesson.title}」参考了文档但没有原文引用`);
    }
    if (course.provenance?.sourceName && lesson.citations?.length) {
      const teaching = lesson.sections
        .map((section, index) => ({ section, index }))
        .filter(({ section }) => !/案例|练习/.test(section.heading));
      const covered = new Set(
        lesson.citations
          .map((citation) => citation.sectionIndex)
          .filter((index) => Number.isInteger(index))
      );
      const missing = teaching.filter(({ index }) => !covered.has(index));
      if (missing.length) {
        issues.push(`「${lesson.title}」有 ${missing.length} 个讲解段没有引用`);
      }
    }
    if (lesson.citations?.length) lessonsWithCitations += 1;
  }
  const text = [
    course.title,
    course.description,
    ...course.lessons.flatMap((lesson) => [
      lesson.title,
      lesson.intro,
      ...lesson.sections.map((section) => `${section.heading}${section.content}`),
    ]),
  ].join('');
  const coverage = goldenSet
    .filter((entry) => text.includes(entry.topic))
    .map((entry) => {
      const hits = entry.keywords.filter((keyword) => text.includes(keyword));
      return {
        topic: entry.topic,
        hits,
        missing: entry.keywords.filter((keyword) => !text.includes(keyword)),
        rate: entry.keywords.length ? hits.length / entry.keywords.length : 0,
      };
    });
  return {
    course,
    issues,
    lessonsWithObjectives,
    lessonsWithQuizBank,
    lessonsWithDemos,
    lessonsWithCitations,
    coverage,
  };
});

console.log(`# 内容评测 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`);
console.log('');
console.log(
  `生成课程 ${report.length} 门，共 ${report.reduce((sum, item) => sum + item.course.lessons.length, 0)} 节。`
);
console.log('');
if (!report.length) {
  console.log('没有可评测的生成课程。');
} else {
  console.log('| 课程 | 节数 | 有目标 | 有多题 | 有演示 | 有引用 | 问题数 |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const item of report) {
    console.log(
      `| ${item.course.title} | ${item.course.lessons.length} | ${item.lessonsWithObjectives} | ${item.lessonsWithQuizBank} | ${item.lessonsWithDemos} | ${item.lessonsWithCitations} | ${item.issues.length} |`
    );
  }
  for (const item of report) {
    if (!item.issues.length && !item.coverage.length) continue;
    console.log('');
    console.log(`## ${item.course.title}`);
    for (const issue of item.issues) console.log(`- ${issue}`);
    for (const coverage of item.coverage) {
      console.log(
        `- ${coverage.topic} 覆盖 ${Math.round(coverage.rate * 100)}%：命中 ${coverage.hits.join('、') || '无'}${coverage.missing.length ? `；缺 ${coverage.missing.join('、')}` : ''}`
      );
    }
  }
}
const issueCount = report.reduce((sum, item) => sum + item.issues.length, 0);
console.log('');
console.log(`结构问题合计 ${issueCount} 条。`);
await closeDatabase();
process.exitCode = issueCount > 0 ? 1 : 0;
process.exit(process.exitCode);
