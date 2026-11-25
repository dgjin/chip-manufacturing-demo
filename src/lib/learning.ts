import type { Course, CourseAccent } from '@/types/learning';

export function getCourseProgress(course: Course) {
  if (!course.lessons.length) return 0;
  return Math.round((course.completedLessonIds.length / course.lessons.length) * 100);
}

export function getCourseDuration(course: Course) {
  return course.lessons.reduce((total, lesson) => total + lesson.duration, 0);
}

export function getContinueLesson(course: Course) {
  return (
    course.lessons.find((lesson) => lesson.id === course.lastLessonId) ??
    course.lessons.find((lesson) => !course.completedLessonIds.includes(lesson.id)) ??
    course.lessons[0]
  );
}

export const accentStyles: Record<
  CourseAccent,
  { background: string; foreground: string; soft: string }
> = {
  violet: { background: '#ddd6fe', foreground: '#5b35d5', soft: '#f2efff' },
  blue: { background: '#cfe3ff', foreground: '#255da8', soft: '#eef5ff' },
  orange: { background: '#ffe0b5', foreground: '#a94e12', soft: '#fff6e9' },
  green: { background: '#d6efd9', foreground: '#2f6b3c', soft: '#f0f8ef' },
  rose: { background: '#f8d4df', foreground: '#a43b5c', soft: '#fff1f5' },
  cyan: { background: '#ccebea', foreground: '#216a68', soft: '#edf8f7' },
};

export function formatDate(date: string) {
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(
    new Date(date)
  );
}
