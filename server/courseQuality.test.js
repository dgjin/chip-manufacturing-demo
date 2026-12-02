import { describe, expect, it } from 'vitest';
import { auditCourse, auditLesson, EXPERT_RULES, qualityBriefing } from './courseQuality.js';
import { curatedCourses } from '../content/courses/index.mjs';

function baseLesson(overrides = {}) {
  return {
    title: '测试章节',
    intro: '导引'.repeat(80),
    sections: [
      { heading: '第一段讲解', content: '这里是讲解内容。'.repeat(40) },
      { heading: '第二段讲解', content: '这里还是讲解内容。'.repeat(40) },
      {
        heading: '案例演示：某产线异常',
        content:
          '场景：某批膜异常。\n\n第一步，查测量条件。\n\n第二步，查熟化记录。\n\n第三步，补熟化复测。',
      },
      { heading: '动手练习与自检', content: '任务：做一遍。'.repeat(20) },
    ],
    keyPoints: ['要点一加依据', '要点二加依据', '要点三加依据'],
    example: '换一个场景：客户反馈翘边，先看位置再看环境。'.repeat(8),
    objectives: ['能解释第一件事', '能解释第二件事'],
    demos: [
      {
        kind: 'principle',
        title: '原理演示标题',
        caption: '说明这段动画在讲什么内容',
        visualBrief: {
          concept: '讲清机制',
          mustShow: ['条件', '结果'],
          mustNotShow: ['不要编参数'],
          altText: '动画展示了从条件到结果的完整过程，用于读屏。',
        },
        steps: [
          { title: '一步', detail: '这一步发生了什么', value: '1' },
          { title: '二步', detail: '这一步发生了什么', value: '2' },
          { title: '三步', detail: '这一步发生了什么', value: '3' },
        ],
      },
      {
        kind: 'process',
        title: '流程演示标题',
        caption: '说明这段流程在讲什么内容',
        visualBrief: {
          concept: '讲清工序',
          mustShow: ['工序一', '工序二'],
          mustNotShow: ['不要写成标准'],
          altText: '流程从第一道工序到第二道工序，展示关键变化。',
        },
        steps: [
          { title: '工序一', detail: '工序一的动作', value: '60℃' },
          { title: '工序二', detail: '工序二的动作', value: '约 24 小时' },
          { title: '工序三', detail: '工序三的动作', value: '3' },
        ],
      },
    ],
    quizItems: [
      {
        question: '问题一',
        objectiveIndex: 0,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 0,
        explanation: '正确项是 A，原因是这样；B 错在……；C 错在……；D 错在……，所以选 A。',
      },
      {
        question: '问题二',
        objectiveIndex: 1,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 1,
        explanation: '正确项是 B，原因是这样；A 错在……；C 错在……；D 错在……，所以选 B。',
      },
      {
        question: '问题三',
        objectiveIndex: 0,
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 2,
        explanation: '正确项是 C，原因是这样；A 错在……；B 错在……；D 错在……，所以选 C。',
      },
    ],
    ...overrides,
  };
}

describe('EXPERT_RULES', () => {
  it('covers the markers the curated courses rely on', () => {
    const text = EXPERT_RULES.join('\n');
    expect(text).toContain('属推断');
    expect(text).toContain('第一步');
    expect(text).toContain('visualBrief');
    expect(EXPERT_RULES.length).toBeGreaterThanOrEqual(6);
  });
});

describe('auditLesson', () => {
  it('passes the reference lesson', () => {
    const { blocking } = auditLesson(baseLesson(), { hasSource: false });
    expect(blocking).toEqual([]);
  });

  it('blocks a lesson without a case section', () => {
    const lesson = baseLesson({
      sections: baseLesson().sections.filter((section) => !/案例/.test(section.heading)),
    });
    const { blocking } = auditLesson(lesson, { hasSource: false });
    expect(blocking.some((issue) => issue.includes('案例'))).toBe(true);
  });

  it('blocks when an objective has no quiz checking it', () => {
    const lesson = baseLesson();
    const orphan = {
      ...lesson.quizItems[0],
      objectiveIndex: 0,
    };
    const quizItems = [
      orphan,
      { ...lesson.quizItems[1], objectiveIndex: 0 },
      { ...lesson.quizItems[2], objectiveIndex: 0 },
    ];
    const { blocking } = auditLesson({ ...lesson, quizItems }, { hasSource: false });
    expect(blocking.some((issue) => issue.includes('没有对应的测验题'))).toBe(true);
  });

  it('passes when every objective has a quiz', () => {
    const lesson = baseLesson();
    const quizItems = lesson.quizItems.map((item, index) => ({
      ...item,
      objectiveIndex: index % lesson.objectives.length,
    }));
    const { blocking } = auditLesson({ ...lesson, quizItems }, { hasSource: false });
    expect(blocking).toEqual([]);
  });

  it('blocks a multi-choice question with too few correct options', () => {
    const lesson = baseLesson();
    const quizItems = lesson.quizItems.map((item, index) =>
      index === 0 ? { ...item, correctIndexes: [0] } : item
    );
    const { blocking } = auditLesson({ ...lesson, quizItems }, { hasSource: false });
    expect(blocking.some((issue) => issue.includes('多选题'))).toBe(true);
  });

  it('accepts a diagnostic multi-choice question', () => {
    const lesson = baseLesson();
    const quizItems = lesson.quizItems.map((item, index) =>
      index === 0 ? { ...item, correctIndexes: [0, 2] } : item
    );
    const { blocking } = auditLesson({ ...lesson, quizItems }, { hasSource: false });
    expect(blocking).toEqual([]);
  });

  it('blocks when the two animation kinds are missing', () => {
    const lesson = baseLesson({ demos: baseLesson().demos.slice(0, 1) });
    const { blocking } = auditLesson(lesson, { hasSource: false });
    expect(blocking.some((issue) => issue.includes('动画'))).toBe(true);
  });

  it('warns when numbers carry no typical-value hedge', () => {
    const lesson = baseLesson({
      sections: [
        { heading: '第一段讲解', content: '烘箱温度 90℃，干燥时间 30 秒。'.repeat(20) },
        baseLesson().sections[1],
        baseLesson().sections[2],
        baseLesson().sections[3],
      ],
    });
    const { style } = auditLesson(lesson, { hasSource: false });
    expect(style.some((issue) => issue.includes('口径'))).toBe(true);
  });

  it('accepts the same numbers once the hedge is present', () => {
    const lesson = baseLesson({
      sections: [
        {
          heading: '第一段讲解',
          content: '烘箱温度典型 60–90℃，干燥时间约 30 秒。'.repeat(20),
        },
        baseLesson().sections[1],
        baseLesson().sections[2],
        baseLesson().sections[3],
      ],
    });
    const { style } = auditLesson(lesson, { hasSource: false });
    expect(style.some((issue) => issue.includes('口径'))).toBe(false);
  });

  it('does not require a hedge for numbers inside the exercise section', () => {
    const lesson = baseLesson({
      sections: [
        baseLesson().sections[0],
        baseLesson().sections[1],
        baseLesson().sections[2],
        {
          heading: '动手练习与自检',
          content: '任务：连续 14 天记录浇水，每次留 2–3 株，照做一遍。'.repeat(8),
        },
      ],
    });
    const { style } = auditLesson(lesson, { hasSource: false });
    expect(style.some((issue) => issue.includes('口径'))).toBe(false);
  });

  it('flags markdown leftovers and missing visualBrief', () => {
    const lesson = baseLesson({
      sections: [
        { heading: '第一段讲解', content: '**重点** 内容。'.repeat(30) },
        baseLesson().sections[1],
        baseLesson().sections[2],
        baseLesson().sections[3],
      ],
      demos: baseLesson().demos.map((demo) => ({ ...demo, visualBrief: undefined })),
    });
    const { style } = auditLesson(lesson, { hasSource: false });
    expect(style.some((issue) => issue.includes('Markdown'))).toBe(true);
    expect(style.some((issue) => issue.includes('visualBrief'))).toBe(true);
  });
});

describe('curated content pack', () => {
  it('ships three courses that pass the expert standard', () => {
    expect(curatedCourses).toHaveLength(3);
    for (const { course, lessons } of curatedCourses) {
      const audit = auditCourse({ ...course, lessons }, { hasSource: true });
      expect(audit.blocking, `${course.title} 结构问题`).toEqual([]);
      expect(audit.style, `${course.title} 风格提示`).toEqual([]);
    }
  });

  it('keeps lesson ids unique and every lesson has two demos', () => {
    const ids = new Set();
    for (const { lessons } of curatedCourses) {
      for (const lesson of lessons) {
        expect(ids.has(lesson.id)).toBe(false);
        ids.add(lesson.id);
        expect(lesson.demos).toHaveLength(2);
        expect(lesson.quizItems.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('qualityBriefing', () => {
  it('turns audit issues into prompt-ready lines, blocking first', () => {
    const lesson = baseLesson({ demos: [] });
    const briefing = qualityBriefing(lesson, { hasSource: false });
    expect(briefing.lines.length).toBeGreaterThan(0);
    expect(briefing.lines[0]).toMatch(/动画|段落|案例/);
  });

  it('caps the list at eight lines', () => {
    const empty = {
      intro: '',
      sections: [{ heading: '只有一段', content: '短' }],
      keyPoints: [],
      example: '',
      objectives: [],
      demos: [],
      quizItems: [],
    };
    expect(qualityBriefing(empty).lines.length).toBeLessThanOrEqual(8);
  });
});
