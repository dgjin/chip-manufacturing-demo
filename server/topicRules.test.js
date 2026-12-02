import { describe, expect, it } from 'vitest';
import { looksTechnical, REQUIRED_SOURCE_MESSAGE } from './topicRules.js';

describe('looksTechnical', () => {
  it('flags technical and process topics', () => {
    expect(looksTechnical('离子注入机的核心工艺')).toBe(true);
    expect(looksTechnical('偏光片保护膜的涂布工艺')).toBe(true);
    expect(looksTechnical('如何判断一片偏光片好不好')).toBe(true);
    expect(looksTechnical('随便一个主题', '显示材料与制造工艺')).toBe(true);
  });

  it('does not flag general knowledge topics', () => {
    expect(looksTechnical('手冲咖啡的水温控制')).toBe(false);
    expect(looksTechnical('唐诗三百首怎么读')).toBe(false);
    expect(looksTechnical('摄影构图入门')).toBe(false);
  });

  it('treats empty input as non-technical', () => {
    expect(looksTechnical('', '')).toBe(false);
    expect(looksTechnical(undefined, undefined)).toBe(false);
  });
});

describe('REQUIRED_SOURCE_MESSAGE', () => {
  it('explains why generation needs a source', () => {
    expect(REQUIRED_SOURCE_MESSAGE).toContain('技术/工艺类');
    expect(REQUIRED_SOURCE_MESSAGE).toContain('不生成');
  });
});
