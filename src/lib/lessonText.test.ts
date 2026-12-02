import { describe, expect, it } from 'vitest';
import {
  countParameters,
  parseLessonContent,
  splitInlineHighlights,
  splitLeadLabel,
  splitNumberedRun,
} from './lessonText';

describe('parseLessonContent', () => {
  it('splits paragraphs on blank lines', () => {
    const nodes = parseLessonContent('第一段。\n\n第二段。');
    expect(nodes).toEqual([
      { type: 'paragraph', text: '第一段。' },
      { type: 'paragraph', text: '第二段。' },
    ]);
  });

  it('groups 第一步/第二步 paragraphs into one step list and strips the prefix', () => {
    const nodes = parseLessonContent(
      '场景：某批膜剥离力偏高。\n\n第一步，先确认测量条件。\n\n第二步，检查熟化记录。\n\n结论：补足熟化时间。'
    );
    expect(nodes[0]).toEqual({ type: 'paragraph', text: '场景：某批膜剥离力偏高。' });
    expect(nodes[1]).toEqual({
      type: 'steps',
      items: ['先确认测量条件。', '检查熟化记录。'],
    });
    expect(nodes[2]).toEqual({ type: 'paragraph', text: '结论：补足熟化时间。' });
  });

  it('keeps bullet lines as a list', () => {
    const nodes = parseLessonContent('- 第一条\n- 第二条\n- 第三条');
    expect(nodes).toEqual([{ type: 'bullets', items: ['第一条', '第二条', '第三条'] }]);
  });

  it('turns a short parenthetical paragraph into a note', () => {
    const nodes = parseLessonContent('正文内容。\n\n（以上参数为行业典型值，属推断。）');
    expect(nodes[1]).toEqual({ type: 'note', text: '以上参数为行业典型值，属推断。' });
  });

  it('returns an empty list for empty content', () => {
    expect(parseLessonContent('   \n\n ')).toEqual([]);
  });
});

describe('splitInlineHighlights', () => {
  it('marks numbers with units and quoted terms', () => {
    const segments = splitInlineHighlights('剥离力典型值 0.05 至 0.3 N/25mm，称为“五膜一胶”。');
    expect(segments.map((segment) => segment.kind)).toEqual([
      'text',
      'number',
      'text',
      'term',
      'text',
    ]);
    expect(segments[1].value).toBe('0.05 至 0.3 N/25mm');
    expect(segments.find((segment) => segment.kind === 'term')?.value).toBe('“五膜一胶”');
  });

  it('keeps plain text untouched when nothing matches', () => {
    const segments = splitInlineHighlights('这一段没有参数。');
    expect(segments).toEqual([{ kind: 'text', value: '这一段没有参数。' }]);
  });
});

describe('countParameters', () => {
  it('counts numeric tokens with units', () => {
    expect(countParameters('烘箱 60℃、90℃、110℃，熟化 24 至 72 小时。')).toBe(4);
  });
});

describe('splitLeadLabel', () => {
  it('separates a short label from the rest of the paragraph', () => {
    expect(splitLeadLabel('完成标准：方案能让工艺和品质两个部门都认可。')).toEqual({
      label: '完成标准',
      rest: '方案能让工艺和品质两个部门都认可。',
    });
  });

  it('ignores paragraphs without a short leading label', () => {
    expect(splitLeadLabel('这是一段普通解释，没有标签。')).toBeNull();
    expect(splitLeadLabel('这句话里有一个冒号：但不是开头。')).toBeNull();
  });
});

describe('splitNumberedRun', () => {
  it('splits a leading 一、二、三、 enumeration into items', () => {
    const result = splitNumberedRun('步骤：一、先记录参数；二、再写范围；三、最后定判定规则。');
    expect(result).toEqual({
      lead: '步骤：',
      items: ['先记录参数', '再写范围', '最后定判定规则。'],
    });
  });

  it('leaves ordinary prose alone', () => {
    expect(splitNumberedRun('这一段提到了一个、两个概念，但没有编号。')).toBeNull();
    expect(splitNumberedRun('结论的用法：先材料，再工艺。')).toBeNull();
  });
});
