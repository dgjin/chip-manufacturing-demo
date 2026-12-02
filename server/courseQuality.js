// 精编课程标准：恒美、新美两门课的写法被抽成规则，供三处共用——
// 1) 生成提示词（EXPERT_RULES）2) 生成后的校验与重试 3) 内容包入库前的检查。
// 规则分两级：blocking 影响结构完整，style 影响读起来像不像「人写的课」。

export const EXPERT_RULES = [
  '语言要口语、具体，先给结论再解释；能用生活里的类比就用，比如把偏光片比作「只放行一个方向的门」。',
  '每个讲解段先写一句结论，再用材料、设备、工序名称和可量化参数把它讲透；不要写「非常重要」「众所周知」这类空话。',
  '凡出现具体数值，必须在同一段里交代口径：写「典型值/约/常见范围/行业量级」，或注明「属推断」；没有依据的数字不要写。',
  '案例演示必须按「场景 → 第一步 → 第二步 → …（至少三步）→ 结论」写，每步单独成段，每步带一个可观察的现象或参数。',
  '动画演示的每一步都要写清「这一步发生什么」，能给关键参数就给（例如 4–6 倍、60℃），没有依据就省略，不要编。',
  '每个动画必须给 visualBrief：concept 一句话、mustShow 2–4 条、mustNotShow 1–2 条、altText 20–120 字，用来约束画面和给读屏用户。',
  '有资料时每节写 3 段讲解 + 案例 + 练习；每个讲解段要么给出逐字引用，要么在段末写明「属推断/典型值」，不能两样都没有。',
  '每条学习目标都必须被至少一道测验题的 objectiveIndex 指向；写了目标却没题检验，视为不合格。',
  '在题量允许时，给最重要的 1–2 条目标再配一道变式题：同一个 objectiveIndex，换一个场景或问法，不要改数字只改措辞。',
  '不要输出 Markdown（**、##、`、- 列表），段落用空行分隔，步骤用「第一步，…」这样的中文写法。',
  '标题要具体，不要都叫「核心概念」；案例段标题以「案例演示：」开头，练习段标题含「动手练习」。',
];

function textLength(value) {
  return String(value || '').trim().length;
}

function clean(value) {
  return String(value ?? '').trim();
}

const UNIT =
  /(\d+(?:\.\d+)?\s*(?:℃|°C|%|倍|nm|μm|µm|mm|cm|kg|g|mL|L|MPa|kPa|Pa|N\/25mm|mJ|kV|V|W|小时|分钟|秒|天))/;
const HEDGE = /(典型|约|常见|量级|推断|左右|大致|以.{0,6}为准)/;

function sectionHasHedge(content) {
  return HEDGE.test(content);
}

/** 单节课的精编标准检查。返回 { blocking, style } 两组问题。 */
export function auditLesson(lesson, { hasSource = false } = {}) {
  const blocking = [];
  const style = [];
  if (!lesson || typeof lesson !== 'object') {
    return { blocking: ['章节内容为空'], style: [] };
  }

  const sections = Array.isArray(lesson.sections) ? lesson.sections : [];
  const headings = sections.map((section) => clean(section?.heading)).filter(Boolean);
  if (sections.length < 4 || sections.length > 5) {
    blocking.push(`段落 ${sections.length} 段（需 4–5 段：讲解 + 案例 + 练习）`);
  }
  if (new Set(headings).size !== headings.length) blocking.push('段落标题重复');

  const teaching = sections.filter((s) => clean(s?.heading) && !/案例|练习/.test(clean(s.heading)));
  if (teaching.length < 2) blocking.push('讲解段少于 2 段');

  const caseSection = sections.find((s) => /案例/.test(clean(s?.heading)));
  if (!caseSection) blocking.push('缺少「案例演示」段');

  const exercise = sections.find((s) => /练习/.test(clean(s?.heading)));
  if (!exercise) blocking.push('缺少「动手练习」段');

  for (const section of teaching) {
    const length = textLength(section.content);
    if (length < 260)
      style.push(`讲解段「${clean(section.heading)}」仅 ${length} 字（精编标准 300+）`);
    if (length > 900) style.push(`讲解段「${clean(section.heading)}」${length} 字，偏长`);
  }

  if (caseSection) {
    const content = clean(caseSection.content);
    const steps = (content.match(/第[一二三四五六七八九十\d]+(步|件|点|条|关)/g) || []).length;
    if (steps < 3 && !new RegExp('步骤[：:].*[一二三]、.*[一二三]、').test(content)) {
      style.push('案例没有按「第一步、第二步…」展开（精编标准至少三步）');
    }
  }

  const example = clean(lesson.example);
  if (example.length < 200) style.push(`延伸案例仅 ${example.length} 字（精编标准 200+）`);
  if (example && !/场景/.test(example)) style.push('延伸案例没有给出「场景」');

  const demos = Array.isArray(lesson.demos) ? lesson.demos : [];
  if (demos.length !== 2) blocking.push(`动画需为 2 段（现在 ${demos.length} 段）`);
  else {
    for (const kind of ['principle', 'process']) {
      if (!demos.some((demo) => demo?.kind === kind)) {
        blocking.push(`缺少${kind === 'principle' ? '原理' : '生产过程'}动画`);
      }
    }
  }
  for (const demo of demos) {
    const steps = Array.isArray(demo?.steps) ? demo.steps : [];
    if (steps.length < 3 || steps.length > 6) {
      blocking.push(`动画「${clean(demo?.title)}」步骤需 3–6 步`);
    }
    const brief = demo?.visualBrief;
    if (!brief || typeof brief !== 'object') {
      style.push(`动画「${clean(demo?.title)}」缺少 visualBrief（画面约束）`);
      continue;
    }
    if (textLength(brief.concept) < 6) style.push(`动画「${clean(demo?.title)}」concept 过短`);
    if (!Array.isArray(brief.mustShow) || brief.mustShow.length < 2) {
      style.push(`动画「${clean(demo?.title)}」mustShow 少于 2 条`);
    }
    if (!Array.isArray(brief.mustNotShow) || brief.mustNotShow.length < 1) {
      style.push(`动画「${clean(demo?.title)}」mustNotShow 少于 1 条`);
    }
    const alt = textLength(brief.altText);
    if (alt < 20 || alt > 140) style.push(`动画「${clean(demo?.title)}」altText 需 20–120 字`);
  }

  const quizItems = Array.isArray(lesson.quizItems) ? lesson.quizItems : [];
  if (quizItems.length < 3 || quizItems.length > 5) blocking.push('测验需 3–5 道');
  for (const quiz of quizItems) {
    if (!Array.isArray(quiz?.options) || quiz.options.length !== 4) {
      blocking.push('每道题需要 4 个选项');
      break;
    }
    if (Array.isArray(quiz.correctOrder)) {
      const order = quiz.correctOrder;
      const expected = [...Array(quiz.options.length).keys()];
      if (order.length < 3 || order.length !== quiz.options.length) {
        blocking.push('排序题需要对所有选项给出顺序');
        break;
      }
      if ([...order].sort((a, b) => a - b).join(',') !== expected.join(',')) {
        blocking.push('排序题的顺序必须是每个选项各出现一次');
        break;
      }
    }
    if (Array.isArray(quiz.correctIndexes)) {
      const picks = [...new Set(quiz.correctIndexes)];
      if (picks.length < 2 || picks.length > 3) {
        blocking.push('多选题需要有 2–3 个正确项');
        break;
      }
      if (picks.some((index) => !Number.isInteger(index) || index < 0 || index > 3)) {
        blocking.push('多选题的正确项超出选项范围');
        break;
      }
    }
    if (textLength(quiz.explanation) < 70) {
      style.push('有测验解析不足 70 字');
      break;
    }
  }

  const objectives = Array.isArray(lesson.objectives) ? lesson.objectives : [];
  if (objectives.length < 2 || objectives.length > 4) blocking.push('学习目标需 2–4 条');
  // 目标不能只写在开头：每条目标都要有至少一道题去检验
  const coveredObjectives = new Set(
    quizItems.map((item) => item?.objectiveIndex).filter((index) => Number.isInteger(index))
  );
  objectives.forEach((objective, index) => {
    if (!coveredObjectives.has(index)) {
      blocking.push(`学习目标「${clean(objective)}」没有对应的测验题`);
    }
  });
  const keyPoints = Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [];
  if (keyPoints.length < 3 || keyPoints.length > 5) blocking.push('知识要点需 3–5 条');

  // 参数口径：没有引用依据时，带单位的数值必须交代「典型/约/推断」。
  if (!hasSource) {
    // 只查讲解段：练习段里的「14 天」「2–3 种」是任务指令，不是对世界的断言。
    for (const section of teaching) {
      const content = clean(section.content);
      if (UNIT.test(content) && !sectionHasHedge(content)) {
        style.push(`「${clean(section.heading)}」出现具体数值，但没有交代口径（典型值/约/属推断）`);
      }
    }
  }

  const allText = [
    lesson.intro,
    ...sections.map((section) => section.content),
    lesson.example,
  ].join('\n');
  if (/\*\*|^##\s|`/m.test(allText)) style.push('正文里出现了 Markdown 标记，应改成纯文本');

  return { blocking, style };
}

/** 整门课检查：逐节汇总，便于内容包入库前一次看全。 */
export function auditCourse(course, { hasSource = false } = {}) {
  const lessons = Array.isArray(course?.lessons) ? course.lessons : [];
  const report = lessons.map((lesson, index) => ({
    index,
    title: clean(lesson?.title),
    ...auditLesson(lesson, { hasSource }),
  }));
  const blocking = report.flatMap((item) =>
    item.blocking.map((issue) => `第 ${item.index + 1} 节《${item.title}》${issue}`)
  );
  const style = report.flatMap((item) =>
    item.style.map((issue) => `第 ${item.index + 1} 节《${item.title}》${issue}`)
  );
  return { blocking, style, lessons: report };
}

/**
 * 把审计结果变成可以直接塞进提示词/界面的句子：
 * 结构问题在前、风格问题在后，最多 8 条，避免提示词被撑爆。
 */
export function qualityBriefing(lesson, options = {}) {
  const audit = auditLesson(lesson, options);
  const lines = [...audit.blocking, ...audit.style].slice(0, 8);
  return { ...audit, lines };
}
