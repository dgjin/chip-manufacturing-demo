import { describe, expect, it } from 'vitest';
import { blockTypeForHeading, buildLessonBlocks } from './lessonBlocks';
import type { Lesson } from '@/types/learning';

const baseLesson = {
  id: 'lesson-1',
  title: '测试',
  duration: 10,
  type: '概念学习',
  intro: '',
  sections: [
    { heading: '原理', content: '讲解' },
    { heading: '案例演示：产线', content: '案例' },
    { heading: '动手练习与自检', content: '练习' },
  ],
  keyPoints: [],
  example: '',
  demos: [
    { kind: 'principle', title: '演示一', caption: '', steps: [] },
    { kind: 'process', title: '演示二', caption: '', steps: [] },
  ],
} as unknown as Lesson;

describe('lesson blocks', () => {
  it('classifies sections and appends one animation block', () => {
    expect(blockTypeForHeading('案例演示：产线')).toBe('case');
    expect(blockTypeForHeading('动手练习与自检')).toBe('exercise');
    expect(blockTypeForHeading('原理')).toBe('explanation');
    const blocks = buildLessonBlocks(baseLesson);
    expect(blocks.map((block) => block.type)).toEqual([
      'explanation',
      'case',
      'exercise',
      'animation',
    ]);
    expect(blocks[3]).toEqual({ type: 'animation', demoIndexes: [0, 1] });
  });
});
