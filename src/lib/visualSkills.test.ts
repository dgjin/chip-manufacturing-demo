import { describe, expect, it } from 'vitest';
import { resolveDemoSkill, resolveDemoStyle } from './visualSkills';
import type { LessonDemo } from '@/types/learning';

const step = { title: '步骤', detail: '说明', icon: 'circle' as const };

describe('resolveDemoSkill', () => {
  it('keeps a valid skill selected by the model', () => {
    const demo: LessonDemo = {
      kind: 'process',
      skill: 'timeline',
      title: '流程',
      caption: '',
      steps: [step],
    };
    expect(resolveDemoSkill(demo)).toBe('timeline');
  });

  it('falls back to layer and cycle skills from content', () => {
    expect(
      resolveDemoSkill({ kind: 'principle', title: '膜层结构', caption: '', steps: [step] })
    ).toBe('layers');
    expect(
      resolveDemoSkill({ kind: 'process', title: '溶剂回收循环', caption: '', steps: [step] })
    ).toBe('cycle');
  });

  it('defaults to flow for process and cause-effect for principle', () => {
    expect(
      resolveDemoSkill({ kind: 'process', title: '普通流程', caption: '', steps: [step] })
    ).toBe('flow');
    expect(
      resolveDemoSkill({ kind: 'principle', title: '为什么会这样', caption: '', steps: [step] })
    ).toBe('cause-effect');
  });
});

describe('resolveDemoStyle', () => {
  it('keeps a valid style and falls back by content type', () => {
    expect(
      resolveDemoStyle({
        kind: 'process',
        style: 'storyboard',
        title: '流程',
        caption: '',
        steps: [step],
      })
    ).toBe('storyboard');
    expect(
      resolveDemoStyle({
        kind: 'process',
        skill: 'layers',
        title: '膜层',
        caption: '',
        steps: [step],
      })
    ).toBe('cutaway');
    expect(
      resolveDemoStyle({
        kind: 'principle',
        skill: 'cause-effect',
        title: '因果',
        caption: '',
        steps: [step],
      })
    ).toBe('whiteboard');
  });
});
