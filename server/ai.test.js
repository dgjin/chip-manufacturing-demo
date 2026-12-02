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
        publishedAt: '2024',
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

describe('web research opt-in', () => {
  it('allows a technical topic when the caller opts into research', () => {
    const result = validateCourseInput({
      ...validInput,
      topic: '离子注入机的核心工艺',
      research: true,
    });
    expect(result.allowWebResearch).toBe(true);
    expect(result.sourceDocument).toBeUndefined();
  });

  it('ignores the research flag for general topics', () => {
    const result = validateCourseInput({
      ...validInput,
      topic: '手冲咖啡的水温控制',
      research: true,
    });
    expect(result.allowWebResearch).toBe(false);
  });

  it('still requires a source for technical topics without the flag', () => {
    expect(() => validateCourseInput({ ...validInput, topic: '离子注入机的核心工艺' })).toThrow(
      /技术\/工艺类/
    );
  });
});

describe('source metadata', () => {
  it('rejects a source without a publication date', () => {
    expect(() =>
      validateCourseInput({
        ...validInput,
        topic: '偏光片来料检验',
        category: '材料与制造',
        sourceDocument: {
          name: '规范.pdf',
          text: '温度 25–35℃。',
          type: '标准/规范',
          publisher: '某标准化技术委员会',
        },
      })
    ).toThrow(/发布年份/);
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

  it('flags a teaching section that has neither a citation nor a disclosure', () => {
    const issues = __testables.citationIssues(
      [validCitations[0], { ...validCitations[0] }],
      chunks,
      sections,
      lessonText
    );
    expect(issues.join('')).toContain('推断口径');
  });

  it('accepts an uncited section that carries a disclosure', () => {
    const disclosed = [
      sections[0],
      { heading: '拉伸倍率', content: '倍率受设备与配方影响，属推断，实际以工艺文件为准。' },
    ];
    // 两条引用都指向第一段，第二段没有引用，但有推断标注
    const issues = __testables.citationIssues(
      [validCitations[0], { ...validCitations[0], quote: '温度 25–35℃' }],
      chunks,
      disclosed,
      disclosed.map((section) => section.content).join('')
    );
    expect(issues.filter((issue) => issue.includes('推断口径'))).toEqual([]);
  });

  it('rejects a source lesson that only has two teaching sections', () => {
    const issues = __testables.lessonIssues(
      {
        title: '测试节',
        intro: '导'.repeat(130),
        sections: [
          { heading: '讲解一', content: '内容'.repeat(220) },
          { heading: '案例演示：场景', content: '内容'.repeat(220) },
          { heading: '动手练习与自检', content: '内容'.repeat(90) },
        ],
        keyPoints: ['要点一加依据说明', '要点二加依据说明', '要点三加依据说明'],
        example: '换一个场景：'.repeat(30),
        objectives: ['能解释第一件事并判断', '能解释第二件事并判断'],
        demos: [],
        quizItems: [],
      },
      [{ id: 'S1', text: '资料片段内容。' }]
    );
    expect(issues.join('')).toContain('3 段讲解');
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

describe('revisionPrompt', () => {
  it('injects the current lesson shortcomings into the rewrite prompt', () => {
    const prompt = __testables.revisionPrompt(
      { title: '测试课程', category: '科技前沿', difficulty: '入门' },
      {
        title: '测试章节',
        duration: 10,
        type: '概念学习',
        intro: '导引',
        objectives: ['目标'],
        sections: [],
        keyPoints: [],
        example: '',
        demos: [],
        quizItems: [],
      },
      '',
      { lines: ['讲解段「原理」仅 240 字（精编标准 300+）', '案例没有按「第一步、第二步…」展开'] }
    );
    expect(prompt).toContain('这一节当前的短板');
    expect(prompt).toContain('讲解段「原理」仅 240 字');
    expect(prompt).toContain('案例没有按');
  });

  it('omits the section when there is nothing to fix', () => {
    const prompt = __testables.revisionPrompt(
      { title: '测试课程', category: '科技前沿', difficulty: '入门' },
      {
        title: '测试章节',
        duration: 10,
        type: '概念学习',
        intro: '',
        sections: [],
        keyPoints: [],
        example: '',
        demos: [],
        quizItems: [],
      },
      '写具体一点',
      { lines: [] }
    );
    expect(prompt).not.toContain('这一节当前的短板');
    expect(prompt).toContain('写具体一点');
  });
});

describe('technical topics need a source', () => {
  const sourceDocument = {
    name: '设备手册节选',
    text: '离子注入机由离子源、质量分析、加速、扫描与靶室组成。'.repeat(10),
    type: '设备/工艺手册',
    publisher: '某设备厂商',
    publishedAt: '2025',
  };

  it('rejects a technical topic without a source document', () => {
    expect(() => validateCourseInput({ ...validInput, topic: '离子注入机的核心工艺' })).toThrow(
      /技术\/工艺类/
    );
  });

  it('accepts the same topic once a source document is attached', () => {
    const result = validateCourseInput({
      ...validInput,
      topic: '离子注入机的核心工艺',
      sourceDocument,
    });
    expect(result.sourceDocument.publisher).toBe('某设备厂商');
    expect(result.strictSource).toBe(true);
  });
});

describe('attachSimulations', () => {
  const base = {
    lessons: [
      { id: 'a', title: '离子注入机的基本组成', intro: '讲设备' },
      { id: 'b', title: '保护膜的涂布与熟化', intro: '讲工艺' },
      { id: 'c', title: '课程总结', intro: '回顾' },
    ],
  };

  it('attaches known models by topic keywords', () => {
    const course = __testables.attachSimulations(base);
    expect(course.lessons[0].simulation.model).toBe('implant-profile');
    expect(course.lessons[1].simulation.model).toBe('adhesive-peel');
    expect(course.lessons[2].simulation).toBeUndefined();
  });

  it('attaches at most two simulations per course', () => {
    const many = {
      lessons: [
        { id: '1', title: '离子注入一', intro: '' },
        { id: '2', title: '离子注入二', intro: '' },
        { id: '3', title: '离子注入三', intro: '' },
      ],
    };
    const course = __testables.attachSimulations(many);
    expect(course.lessons.filter((lesson) => lesson.simulation)).toHaveLength(2);
  });

  it('keeps an existing simulation untouched', () => {
    const existing = {
      lessons: [{ id: 'x', title: '离子注入', intro: '', simulation: { model: 'adhesive-peel' } }],
    };
    const course = __testables.attachSimulations(existing);
    expect(course.lessons[0].simulation.model).toBe('adhesive-peel');
  });
});
