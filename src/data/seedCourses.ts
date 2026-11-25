import { buildCourse } from '@/lib/courseGenerator';
import type { Course } from '@/types/learning';

const samples: Array<{
  id: string;
  topic: string;
  category: string;
  completed: number;
  favorite: boolean;
  createdAt: string;
}> = [
  {
    id: 'sample-chip',
    topic: '芯片制造基础',
    category: '科技前沿',
    completed: 2,
    favorite: true,
    createdAt: '2026-11-18T08:00:00.000Z',
  },
  {
    id: 'sample-mind',
    topic: '认知心理学',
    category: '心理认知',
    completed: 1,
    favorite: false,
    createdAt: '2026-11-16T08:00:00.000Z',
  },
  {
    id: 'sample-photo',
    topic: '摄影构图',
    category: '视觉艺术',
    completed: 0,
    favorite: true,
    createdAt: '2026-11-14T08:00:00.000Z',
  },
  {
    id: 'sample-data',
    topic: '数据思维',
    category: '商业思维',
    completed: 0,
    favorite: false,
    createdAt: '2026-11-12T08:00:00.000Z',
  },
  {
    id: 'sample-japanese',
    topic: '日语入门',
    category: '语言文化',
    completed: 4,
    favorite: false,
    createdAt: '2026-11-08T08:00:00.000Z',
  },
  {
    id: 'sample-coffee',
    topic: '咖啡风味与萃取',
    category: '生活美学',
    completed: 0,
    favorite: false,
    createdAt: '2026-11-06T08:00:00.000Z',
  },
];

export const seedCourses: Course[] = samples.map((sample) => {
  const course = buildCourse(
    {
      topic: sample.topic,
      category: sample.category,
      difficulty: sample.topic === '芯片制造基础' ? '进阶' : '入门',
      lessonCount: sample.topic === '芯片制造基础' ? 6 : 4,
      prompt: '',
    },
    sample.id,
    sample.createdAt
  );
  course.visibility = 'shared';
  course.favorite = sample.favorite;
  course.completedLessonIds = course.lessons.slice(0, sample.completed).map((lesson) => lesson.id);
  course.lastLessonId = course.lessons[Math.min(sample.completed, course.lessons.length - 1)].id;
  return course;
});
