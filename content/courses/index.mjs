// 精编课程包：随项目发布的两门课，既是内置内容，也是 AI 生成的参照样本。
// 校验入口：node scripts/content-seed.mjs（先用 server/courseQuality.js 检查再入库）。
import { course as hengmeiCourse } from './hengmei/meta.mjs';
import { lessons as hengmeiLessonsA } from './hengmei/lessons-a.mjs';
import { lessons as hengmeiLessonsB } from './hengmei/lessons-b.mjs';
import { course as kaishitongCourse } from './kaishitong/meta.mjs';
import { lessons as kaishitongLessonsA } from './kaishitong/lessons-a.mjs';
import { lessons as kaishitongLessonsB } from './kaishitong/lessons-b.mjs';
import { course as xinmeiCourse } from './xinmei/meta.mjs';
import { lessons as xinmeiLessonsA } from './xinmei/lessons-a.mjs';
import { lessons as xinmeiLessonsB } from './xinmei/lessons-b.mjs';
import { quizAdditions } from './quiz-additions.mjs';
import { quizPilots } from './quiz-pilots.mjs';
import { quizRestore } from './quiz-restore.mjs';

// 每条学习目标都要有题检验：补齐的题按 lessonId 合并进来
function withExtraQuizzes(lessons) {
  return lessons.map((lesson) => {
    const extra = [
      ...(quizAdditions[lesson.id] || []),
      ...(quizPilots[lesson.id] || []),
      ...(quizRestore[lesson.id] || []),
    ];
    if (!extra.length) return lesson;
    return { ...lesson, quizItems: [...(lesson.quizItems || []), ...extra] };
  });
}

export const curatedCourses = [
  {
    course: hengmeiCourse,
    lessons: withExtraQuizzes([...hengmeiLessonsA, ...hengmeiLessonsB]),
  },
  {
    course: kaishitongCourse,
    lessons: withExtraQuizzes([...kaishitongLessonsA, ...kaishitongLessonsB]),
  },
  {
    course: xinmeiCourse,
    lessons: withExtraQuizzes([...xinmeiLessonsA, ...xinmeiLessonsB]),
  },
];

export function findCuratedCourse(id) {
  return curatedCourses.find((item) => item.course.id === id) || null;
}
