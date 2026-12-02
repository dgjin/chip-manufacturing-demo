import type { Lesson } from '@/types/learning';

export type LessonContentNode =
  | { type: 'paragraph'; text: string }
  | { type: 'steps'; items: string[] }
  | { type: 'bullets'; items: string[] }
  | { type: 'note'; text: string };

const STEP_PREFIX = /^第[一二三四五六七八九十百\d]+步\s*[，、,：:]\s*/;
const STEP_LINE = /^第[一二三四五六七八九十百\d]+步/;
const BULLET_LINE = /^[-·•*]\s+/;

/**
 * 把课程正文（纯文本，段落用空行分隔）解析成可排版的块。
 * 识别的结构只有四种：步骤、要点列表、括注、普通段落。
 * 不用 Markdown 解析器：内容由模型生成，标记并不稳定。
 */
export function parseLessonContent(raw: string): LessonContentNode[] {
  const text = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const chunks = text
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const nodes: LessonContentNode[] = [];
  let pendingSteps: string[] = [];

  const flushSteps = () => {
    if (pendingSteps.length) {
      nodes.push({ type: 'steps', items: pendingSteps });
      pendingSteps = [];
    }
  };

  for (const chunk of chunks) {
    const lines = chunk
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length && lines.every((line) => BULLET_LINE.test(line))) {
      flushSteps();
      nodes.push({
        type: 'bullets',
        items: lines.map((line) => line.replace(BULLET_LINE, '')),
      });
      continue;
    }

    if (lines.length > 1 && lines.every((line) => STEP_LINE.test(line))) {
      flushSteps();
      nodes.push({
        type: 'steps',
        items: lines.map((line) => line.replace(STEP_PREFIX, '')),
      });
      continue;
    }

    if (STEP_LINE.test(chunk)) {
      pendingSteps.push(chunk.replace(STEP_PREFIX, ''));
      continue;
    }

    flushSteps();

    // 整段被括号包住，且不长：当作“数值口径说明”，单独排成小字注
    if (/^（[^（）]{4,160}）$/.test(chunk)) {
      nodes.push({ type: 'note', text: chunk.slice(1, -1) });
      continue;
    }

    nodes.push({ type: 'paragraph', text: chunk });
  }

  flushSteps();
  return nodes;
}

export type InlineSegment = { kind: 'text' | 'number' | 'term'; value: string };

// 只高亮“数值 + 单位”的紧凑片段，避免把整句染色。
const NUMBER_UNIT =
  /(\d+(?:\.\d+)?(?:\s*[–\-—~～至]\s*\d+(?:\.\d+)?)?\s*(?:℃|°C|N\/25mm|N\/15mm|mJ\/cm²|g\/m²|kN\/m|%|倍|nm|μm|µm|um|mm|cm|kg|mg|g|mL|L|MPa|kPa|Pa|psi|rpm|lx|RH|kN|mJ|mA|kV|V|W|kHz|GHz|Hz|ppm|ppb|小时|分钟|秒|摄氏度))/g;
const TERM = /(“[^”]{1,24}”|「[^」]{1,24}」)/g;

/** 把一段文字切成“普通文字 / 参数 / 术语”三类片段，交给渲染层分别强调。 */
export function splitInlineHighlights(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const pattern = new RegExp(`${NUMBER_UNIT.source}|${TERM.source}`, 'g');
  let lastIndex = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ kind: 'text', value: text.slice(lastIndex, index) });
    }
    const value = match[0];
    segments.push({ kind: /[“「]/.test(value) ? 'term' : 'number', value });
    lastIndex = index + value.length;
  }
  if (lastIndex < text.length) {
    segments.push({ kind: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}

const CN_NUM = '[一二三四五六七八九十]';

/**
 * 把「步骤：一、……；二、……；三、……」这种行内枚举拆成步骤列表。
 * 只在段首是“一、”且至少两段时才拆，避免误伤正文里的顿号与分号。
 */
export function splitNumberedRun(text: string): { lead: string; items: string[] } | null {
  const leadMatch = text.match(/^(.{0,12}?[：:])\s*/);
  const lead = leadMatch ? leadMatch[1] : '';
  const body = leadMatch ? text.slice(leadMatch[0].length) : text;
  if (!new RegExp(`^${CN_NUM}、`).test(body)) return null;
  const parts = body.split(new RegExp(`；\\s*(?=${CN_NUM}、)`));
  if (parts.length < 2) return null;
  const items = parts
    .map((part) => part.replace(new RegExp(`^${CN_NUM}、\\s*`), '').trim())
    .filter(Boolean);
  return items.length >= 2 ? { lead, items } : null;
}

/**
 * 段落开头的短标签（“任务：”“完成标准：”“结论的用法：”）单独加粗，
 * 让练习和案例一眼能扫到结构；标签过长或含标点就不动。
 */
export function splitLeadLabel(text: string): { label: string; rest: string } | null {
  const match = text.match(/^([^\s：:，。；]{1,8})[：:]\s*(.+)$/s);
  if (!match) return null;
  const [, label, rest] = match;
  if (!label || !rest) return null;
  return { label, rest };
}

export function sectionKind(heading: string): 'explanation' | 'case' | 'exercise' {
  if (/案例/.test(heading)) return 'case';
  if (/练习|自检|动手/.test(heading)) return 'exercise';
  return 'explanation';
}

/** 统计正文里被高亮的参数个数，用来在章节头显示“可核对参数 N 处”。 */
export function countParameters(content: string): number {
  return (content.match(NUMBER_UNIT) || []).length;
}

export function lessonParameterCount(lesson: Lesson): number {
  return lesson.sections.reduce((sum, section) => sum + countParameters(section.content), 0);
}
