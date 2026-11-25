import type { Course, Lesson, LessonMedia, ProcessAnimationId } from '@/types/learning';

const processMediaCopy: Record<ProcessAnimationId, { title: string; caption: string }> = {
  'silicon-purification': {
    title: '硅提纯工艺',
    caption: '观察石英砂还原、高温熔融与单晶硅生长，理解电子级硅材料的来源。',
  },
  'wafer-manufacturing': {
    title: '晶圆制造工艺',
    caption: '从单晶硅棒到镜面晶圆，查看切片、研磨与抛光之间的工序关系。',
  },
  photolithography: {
    title: '光刻图形转移',
    caption: '跟随 EUV 光源、掩模版与透镜系统，观察电路图形如何转移到光刻胶。',
  },
  etching: {
    title: '等离子体刻蚀',
    caption: '观察等离子体在掩膜保护下移除材料，形成精确的微观沟槽结构。',
  },
  'ion-implantation': {
    title: '离子注入过程',
    caption: '查看掺杂离子如何进入硅晶格，并通过能量与剂量控制改变局部电学性质。',
  },
  'thin-film-deposition': {
    title: '薄膜沉积过程',
    caption: '观察材料在晶圆表面逐层沉积，理解绝缘层与导电层的形成方式。',
  },
  cmp: {
    title: '化学机械抛光',
    caption: '通过化学腐蚀与机械研磨的协同作用，理解晶圆表面如何恢复全局平坦。',
  },
  metallization: {
    title: '金属互连构建',
    caption: '查看金属层如何连接不同器件，形成多层立体电路网络。',
  },
  packaging: {
    title: '芯片封装结构',
    caption: '观察晶粒、电气连接与封装外壳的关系，理解保护、连接和散热功能。',
  },
  testing: {
    title: '晶圆与成品测试',
    caption: '跟随测试探针和扫描过程，理解缺陷识别、性能验证与良率控制。',
  },
};

const chipLessonProcessIds: ProcessAnimationId[][] = [
  ['silicon-purification', 'wafer-manufacturing'],
  ['photolithography'],
  ['etching', 'ion-implantation'],
  ['thin-film-deposition', 'cmp', 'metallization'],
  ['packaging'],
  ['testing'],
];

export function getProcessMedia(processIds: ProcessAnimationId[]): LessonMedia[] {
  return processIds.map((processId) => ({
    type: 'process-animation',
    processId,
    ...processMediaCopy[processId],
  }));
}

export function getChipLessonMedia(lessonIndex: number) {
  const processIds = chipLessonProcessIds[lessonIndex];
  return processIds ? getProcessMedia(processIds) : undefined;
}

const chipMediaMatchers: { pattern: RegExp; processIds: ProcessAnimationId[] }[] = [
  { pattern: /光刻|曝光|显影|掩模|掩膜/g, processIds: ['photolithography'] },
  { pattern: /刻蚀|离子注入|掺杂/g, processIds: ['etching', 'ion-implantation'] },
  {
    pattern: /薄膜|沉积|化学机械|平坦化|金属互连|金属化/g,
    processIds: ['thin-film-deposition', 'cmp', 'metallization'],
  },
  { pattern: /封装|晶粒|散热/g, processIds: ['packaging'] },
  { pattern: /测试|良率|缺陷检测|探针/g, processIds: ['testing'] },
  {
    pattern: /石英砂|硅提纯|单晶硅|硅棒|切片|晶圆制造/g,
    processIds: ['silicon-purification', 'wafer-manufacturing'],
  },
];

function getRelevantChipLessonMedia(lesson: Lesson, lessonIndex: number) {
  const content = [
    lesson.title,
    lesson.intro,
    lesson.example,
    ...lesson.sections.map((section) => `${section.heading}${section.content}`),
  ].join('');
  let bestMatch: { processIds: ProcessAnimationId[]; score: number } | undefined;
  for (const matcher of chipMediaMatchers) {
    const score = content.match(matcher.pattern)?.length || 0;
    if (score > (bestMatch?.score || 0)) bestMatch = { processIds: matcher.processIds, score };
  }
  return bestMatch ? getProcessMedia(bestMatch.processIds) : getChipLessonMedia(lessonIndex);
}

export function withOriginalCourseMedia(course: Course): Course {
  if (!/芯片|半导体|晶圆|光刻/.test(course.topic)) return course;
  return {
    ...course,
    lessons: course.lessons.map((lesson, index) => ({
      ...lesson,
      media: lesson.media?.length ? lesson.media : getRelevantChipLessonMedia(lesson, index),
    })),
  };
}
