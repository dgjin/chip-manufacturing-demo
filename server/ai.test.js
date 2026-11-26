import { describe, expect, it } from 'vitest';
import { __testables, validateCourseInput, validateDraftCourse } from './ai.js';

const validInput = {
  topic: '手冲咖啡入门',
  category: '生活美学',
  difficulty: '入门',
  lessonCount: 3,
  prompt: '',
};

describe('validateCourseInput', () => {
  it('accepts a valid input and trims fields', () => {
    const result = validateCourseInput({ ...validInput, topic: '  手冲咖啡  ' });
    expect(result.topic).toBe('手冲咖啡');
    expect(result.lessonCount).toBe(3);
  });

  it('rejects a lesson count outside 3–6', () => {
    expect(() => validateCourseInput({ ...validInput, lessonCount: 2 })).toThrow();
    expect(() => validateCourseInput({ ...validInput, lessonCount: 7 })).toThrow();
  });

  it('rejects an empty topic', () => {
    expect(() => validateCourseInput({ ...validInput, topic: '   ' })).toThrow();
  });

  it('requires an annotated source for technical topics', () => {
    expect(() =>
      validateCourseInput({
        ...validInput,
        topic: '偏光片来料检验',
        category: '材料与制造',
      })
    ).toThrow();
    const result = validateCourseInput({
      ...validInput,
      topic: '偏光片来料检验',
      category: '材料与制造',
      sourceDocument: {
        name: '偏光片检验规范.pdf',
        text: '温度 25–35℃，偏振度不低于 99.9%。',
        type: '标准/规范',
        publisher: '某标准化技术委员会',
      },
    });
    expect(result.sourceDocument.publisher).toBe('某标准化技术委员会');
    expect(result.strictSource).toBe(true);
  });

  it('rejects a source without publisher or type', () => {
    expect(() =>
      validateCourseInput({
        ...validInput,
        topic: '偏光片来料检验',
        category: '材料与制造',
        sourceDocument: {
          name: '规范.pdf',
          text: '温度 25–35℃。',
          type: '标准/规范',
        },
      })
    ).toThrow();
  });
});

describe('parseCoursePayload', () => {
  it('parses JSON wrapped in a code fence and prose', () => {
    const payload = __testables.parseCoursePayload(
      '这是结果：\n```json\n{"title":"测试","lessons":[]}\n```\n以上。'
    );
    expect(payload.title).toBe('测试');
  });
});

describe('lessonIssues', () => {
  it('reports missing structure instead of throwing', () => {
    const issues = __testables.lessonIssues({});
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.join('')).toContain('段落');
  });
});

describe('outlineIssues', () => {
  it('flags a chapter count mismatch', () => {
    const issues = __testables.outlineIssues(
      {
        title: '测试',
        description: '一'.repeat(90),
        lessons: [{ title: '第一章', objective: '能说出测试目标' }],
      },
      validInput
    );
    expect(issues.join('')).toContain('章节数');
  });
});

describe('source citations', () => {
  const chunks = [
    {
      id: 'S1',
      text: '碘浓度典型值 0.5–1.5 g/L，温度 25–35℃，染色时间 30–120 秒。',
    },
    {
      id: 'S2',
      text: '拉伸在 35–45℃ 的硼酸溶液中进行，倍率 4–6 倍。',
    },
  ];

  const sections = [
    {
      heading: '染色温度',
      content: '碘浓度典型值 0.5–1.5 g/L，温度 25–35℃，染色时间 30–120 秒。',
    },
    {
      heading: '拉伸倍率',
      content: '拉伸在 35–45℃ 的硼酸溶液中进行，倍率 4–6 倍。',
    },
  ];
  const lessonText = sections.map((section) => section.content).join('');
  const validCitations = [
    {
      sourceId: 'S1',
      sectionIndex: 0,
      quote: '碘浓度典型值 0.5–1.5 g/L',
      claim: '碘浓度典型值 0.5–1.5 g/L',
    },
    {
      sourceId: 'S2',
      sectionIndex: 1,
      quote: '拉伸在 35–45℃ 的硼酸溶液中进行，倍率 4–6 倍。',
      claim: '拉伸在 35–45℃ 的硼酸溶液中进行，倍率 4–6 倍。',
    },
  ];

  it('accepts citations that cover every teaching section', () => {
    const issues = __testables.citationIssues(validCitations, chunks, sections, lessonText);
    expect(issues).toEqual([]);
  });

  it('rejects a paraphrased quote', () => {
    const issues = __testables.citationIssues(
      [{ ...validCitations[0], quote: '碘浓度大概在 0.5 到 1.5 克每升' }, validCitations[1]],
      chunks,
      sections,
      lessonText
    );
    expect(issues.join('')).toContain('逐字');
  });

  it('flags a teaching section without a citation', () => {
    const issues = __testables.citationIssues(
      [validCitations[0], { ...validCitations[1], sectionIndex: 0 }],
      chunks,
      sections,
      lessonText
    );
    expect(issues.join('')).toContain('没有引用');
  });

  it('requires citations when source chunks are present', () => {
    expect(__testables.citationIssues([], chunks, sections, lessonText).length).toBeGreaterThan(0);
  });

  it('builds stable chunk ids for short and long documents', () => {
    const short = __testables.buildSourceChunks('一段短资料。', {
      title: '测试',
      objective: '测试目标',
    });
    expect(short).toHaveLength(1);
    expect(short[0].id).toBe('S1');
    const long = `${'偏光片染色拉伸的工艺参数与判断标准。'.repeat(400)}`;
    const built = __testables.buildSourceChunks(long, {
      title: '偏光片',
      objective: '染色拉伸',
    });
    expect(built.length).toBeGreaterThan(1);
    expect(new Set(built.map((chunk) => chunk.id)).size).toBe(built.length);
  });

  it('keeps only citations that can be verified', () => {
    const normalized = __testables.normalizeCitations(
      [
        { sourceId: 'S1', quote: '温度 25–35℃', note: '染色温度' },
        { sourceId: 'S2', quote: '不存在的原句' },
      ],
      chunks
    );
    expect(normalized).toHaveLength(1);
    expect(normalized[0].sourceId).toBe('S1');
    expect(normalized[0].note).toBe('染色温度');
  });

  it('keeps a claim only when it appears verbatim in the lesson text', () => {
    const lessonText = '碘浓度典型值 0.5–1.5 g/L，温度 25–35℃。';
    const normalized = __testables.normalizeCitations(
      [
        { sourceId: 'S1', quote: '温度 25–35℃', claim: '温度 25–35℃' },
        { sourceId: 'S1', quote: '染色时间 30–120 秒', claim: '这句结论不在正文里' },
      ],
      chunks,
      lessonText
    );
    expect(normalized).toHaveLength(2);
    expect(normalized[0].claim).toBe('温度 25–35℃');
    expect(normalized[1].claim).toBeUndefined();
  });
});

describe('validateDraftCourse', () => {
  it('accepts a minimal valid draft', () => {
    const draft = {
      title: '测试课程',
      lessons: [{ id: 'l1', title: '第一节', sections: [] }],
    };
    expect(validateDraftCourse(draft)).toBe(draft);
  });

  it('rejects drafts without lessons or with duplicate ids', () => {
    expect(() => validateDraftCourse({ title: '测试', lessons: [] })).toThrow();
    expect(() =>
      validateDraftCourse({
        title: '测试',
        lessons: [
          { id: 'l1', title: '第一节', sections: [] },
          { id: 'l1', title: '重复', sections: [] },
        ],
      })
    ).toThrow();
  });
});

describe('visual skill selection', () => {
  it('keeps a valid skill chosen by the model', () => {
    expect(__testables.inferDemoSkill({ kind: 'process', skill: 'timeline' })).toBe('timeline');
  });

  it('falls back to content-based skills', () => {
    expect(
      __testables.inferDemoSkill({
        kind: 'process',
        title: '多层膜贴合',
        caption: 'PVA 与 TAC 层之间的界面',
      })
    ).toBe('layers');
    expect(
      __testables.inferDemoSkill({
        kind: 'process',
        title: '循环回收',
        caption: '溶剂回收与再利用',
      })
    ).toBe('cycle');
  });

  it('defaults process demos to flow and principle demos to cause-effect', () => {
    expect(__testables.inferDemoSkill({ kind: 'process', title: '常规流程' })).toBe('flow');
    expect(__testables.inferDemoSkill({ kind: 'principle', title: '为什么会这样' })).toBe(
      'cause-effect'
    );
  });
});

describe('auto citations', () => {
  it('fills every teaching section with an exact source sentence when the model missed it', () => {
    const payload = {
      sections: [
        { heading: '碘染条件', content: '碘浓度和染色温度会影响吸附量。' },
        { heading: '拉伸条件', content: '拉伸温度和倍率会影响取向。' },
        { heading: '案例演示：某产线', content: '按步骤排查。' },
        { heading: '动手练习与自检', content: '复述步骤。' },
      ],
      citations: [],
    };
    const chunks = [
      {
        id: 'S1',
        text: '碘浓度相对于水100重量份优选为0.1重量份～0.5重量份。拉伸浴的液温优选为40℃～85℃。',
      },
    ];
    const filled = __testables.autoFillCitations(payload, chunks);
    expect(filled.citations).toHaveLength(2);
    expect(filled.citations.every((citation) => citation.auto && citation.sectionIndex >= 0)).toBe(
      true
    );
    expect(filled.citations.map((citation) => citation.sectionIndex).sort()).toEqual([0, 1]);
  });
});

describe('visual style selection', () => {
  it('keeps a valid style and falls back by content type', () => {
    expect(__testables.inferDemoStyle({ kind: 'process', style: 'storyboard' })).toBe('storyboard');
    expect(__testables.inferDemoStyle({ kind: 'process', skill: 'layers' })).toBe('cutaway');
    expect(__testables.inferDemoStyle({ kind: 'principle', skill: 'cause-effect' })).toBe(
      'whiteboard'
    );
    expect(__testables.inferDemoStyle({ kind: 'process', skill: 'flow' })).toBe('technical-line');
  });
});

describe('visual brief fallback', () => {
  it('builds a usable brief when the model omits it', () => {
    const brief = __testables.normalizeVisualBrief(
      undefined,
      { title: '层间贴合', caption: '展示贴合顺序' },
      [{ title: '放卷' }, { title: '贴合' }]
    );
    expect(brief.concept).toBe('层间贴合');
    expect(brief.mustShow).toEqual(['放卷', '贴合']);
    expect(brief.mustNotShow.length).toBeGreaterThan(0);
    expect(brief.altText).toContain('层间贴合');
  });
});
