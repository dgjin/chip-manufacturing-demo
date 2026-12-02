import { describe, expect, it } from 'vitest';
import {
  applyPronunciation,
  buildLessonScript,
  DEFAULT_VOICE,
  narrationKey,
  resolveVoice,
} from './narration.js';

describe('resolveVoice', () => {
  it('falls back to the default voice for unknown keys', () => {
    expect(resolveVoice('warm').voice).toBe('zh-CN-XiaoxiaoNeural');
    expect(resolveVoice('nope').key).toBe(DEFAULT_VOICE);
    expect(resolveVoice(undefined).key).toBe(DEFAULT_VOICE);
  });
});

describe('applyPronunciation', () => {
  it('spells out abbreviations and reads symbols as words', () => {
    expect(applyPronunciation('PVA 膜在 25℃ 下拉伸，厚度 40μm。')).toBe(
      'P V A 膜在 25摄氏度 下拉伸，厚度 40微米。'
    );
  });

  it('fixes polyphones without touching normal words', () => {
    expect(applyPronunciation('重新做一遍')).toBe('崇新做一遍');
    expect(applyPronunciation('这个行业很新')).toBe('这个航业很新');
  });
});

describe('buildLessonScript', () => {
  const lesson = {
    title: '精密保护膜',
    intro: '本节讲保护膜的三层结构。',
    sections: [
      { heading: '三层结构', content: '基材、压敏胶、离型膜。' },
      { heading: '案例演示：剥离力异常', content: '第一步，先确认测量条件。' },
    ],
    example: '换个场景：客户反馈翘边。',
    keyPoints: ['剥离力由涂布量决定', '熟化让交联走完'],
  };

  it('reads title, intro, sections, example and key points in order', () => {
    const script = buildLessonScript(lesson);
    expect(script).toContain('这一节讲的是：精密保护膜。');
    expect(script).toContain('本节讲保护膜的三层结构。');
    expect(script).toContain('三层结构。');
    expect(script).toContain('换个场景，再用一次。');
    expect(script).toContain('第 1 点，剥离力由涂布量决定');
    expect(script.indexOf('这一节讲的是')).toBeLessThan(script.indexOf('记住这几个要点'));
  });

  it('drops bracketed asides into plain sentences and strips quotes', () => {
    const script = buildLessonScript({
      ...lesson,
      sections: [{ heading: '口径', content: '这里是“典型值”（实际以规格书为准）。' }],
    });
    expect(script).not.toContain('“');
    expect(script).toContain('实际以规格书为准');
  });

  it('skips empty parts without leaving dangling punctuation', () => {
    const script = buildLessonScript({ title: '只有标题', sections: [], keyPoints: [] });
    expect(script.trim()).toBe('这一节讲的是：只有标题。');
  });
});

describe('narrationKey', () => {
  it('is stable for the same content and differs across voices', async () => {
    const first = await narrationKey('warm', '同样的内容');
    const second = await narrationKey('warm', '同样的内容');
    const other = await narrationKey('sunny', '同样的内容');
    expect(first).toBe(second);
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[0-9a-f]{32}$/);
  });
});
