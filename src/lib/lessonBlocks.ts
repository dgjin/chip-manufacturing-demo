import type { Lesson, LessonBlock } from '@/types/learning';

export function blockTypeForHeading(heading: string): 'explanation' | 'case' | 'exercise' {
  if (/案例/.test(heading)) return 'case';
  if (/练习|自检/.test(heading)) return 'exercise';
  return 'explanation';
}

export function buildLessonBlocks(lesson: Lesson): LessonBlock[] {
  const blocks: LessonBlock[] = lesson.sections.map((section) => ({
    type: blockTypeForHeading(section.heading),
    heading: section.heading,
    content: section.content,
  }));
  if (lesson.demos?.length) {
    blocks.push({ type: 'animation', demoIndexes: lesson.demos.map((_, index) => index) });
  }
  return blocks;
}
