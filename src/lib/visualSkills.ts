import { visualStyleOptions } from '@/types/learning';
import type { LessonDemo, VisualSkill, VisualStyle } from '@/types/learning';

export type VisualLayout = 'flow' | 'layers' | 'cycle' | 'grid';

export const visualSkillOptions: VisualSkill[] = [
  'flow',
  'timeline',
  'layers',
  'cycle',
  'cause-effect',
  'compare',
  'hierarchy',
  'wave',
  'anatomy',
];

export const visualSkillMeta: Record<
  VisualSkill,
  { label: string; layout: VisualLayout; hint: string }
> = {
  flow: { label: '流程线', layout: 'flow', hint: '按先后顺序排成一条工艺线' },
  timeline: { label: '时间轴', layout: 'flow', hint: '沿时间顺序展示阶段变化' },
  layers: { label: '分层结构', layout: 'layers', hint: '用层叠结构看膜层与界面' },
  cycle: { label: '循环图', layout: 'cycle', hint: '展示循环、回收或反复过程' },
  'cause-effect': { label: '因果链', layout: 'flow', hint: '从条件到结果追因果' },
  compare: { label: '对比矩阵', layout: 'grid', hint: '并排对照不同方案或状态' },
  hierarchy: { label: '分类树', layout: 'grid', hint: '按类别和层级组织对象' },
  wave: { label: '波形/光路', layout: 'flow', hint: '沿波或光路看传递过程' },
  anatomy: { label: '结构剖面', layout: 'layers', hint: '像剖面图一样看内部组成' },
};

export function resolveDemoSkill(demo: LessonDemo): VisualSkill {
  if (demo.skill && visualSkillOptions.includes(demo.skill)) return demo.skill;
  const text = `${demo.title}${demo.caption}${demo.steps
    .map((step) => `${step.title}${step.detail}`)
    .join('')}`;
  if (/循环|回收|闭环|反复|周期/.test(text)) return 'cycle';
  if (/层|膜|界面|剖面|结构/.test(text)) return 'layers';
  if (/时间|阶段|演变|历史|先后/.test(text)) return 'timeline';
  if (/对比|比较|优劣|差别|区别/.test(text)) return 'compare';
  if (/分类|层级|树|归类|类型/.test(text)) return 'hierarchy';
  if (/波|光|信号|频率|振动|光路/.test(text)) return 'wave';
  if (/组成|部件|截面|解剖|内部/.test(text)) return 'anatomy';
  if (/导致|影响|因果|因为|所以|引起/.test(text)) return 'cause-effect';
  return demo.kind === 'process' ? 'flow' : 'cause-effect';
}

export const visualStyleMeta: Record<
  VisualStyle,
  {
    label: string;
    hint: string;
    shell: string;
    node: string;
    active: string;
    title: string;
    detail: string;
    value: string;
    connector: string;
    iconBg: string;
    ring: string;
  }
> = {
  'technical-line': {
    label: '工程线稿',
    hint: '深色底、细线框，适合工序与流程',
    shell: '',
    node: 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25',
    active:
      'border-cyan-300/60 bg-cyan-400/10 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.12)]',
    title: 'text-slate-200',
    detail: 'text-slate-500',
    value: 'text-slate-500',
    connector: 'text-slate-600',
    iconBg: 'bg-white/5',
    ring: 'border-white/15',
  },
  whiteboard: {
    label: '白板讲解',
    hint: '纸张底色、手写感边框，适合原理与因果',
    shell: 'rounded-xl border border-amber-200/70 bg-[#f7f1e3] p-3 text-zinc-800 shadow-inner',
    node: 'border-zinc-300 bg-white/80 text-zinc-600 hover:border-amber-400',
    active: 'border-amber-500 bg-amber-100 text-zinc-900 shadow-[0_4px_18px_rgba(180,120,20,0.16)]',
    title: 'text-zinc-800',
    detail: 'text-zinc-500',
    value: 'text-amber-700',
    connector: 'text-amber-600/50',
    iconBg: 'bg-black/[0.04]',
    ring: 'border-amber-300/60',
  },
  cutaway: {
    label: '剖面/等距',
    hint: '层叠厚度与结构高亮，适合膜层和设备',
    shell:
      'rounded-xl border border-orange-300/15 bg-[#09131d] p-3 shadow-[inset_0_0_30px_rgba(251,146,60,0.05)]',
    node: 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-orange-300/40',
    active:
      'border-orange-300/70 bg-orange-400/10 text-orange-100 shadow-[0_0_22px_rgba(251,146,60,0.14)]',
    title: 'text-slate-100',
    detail: 'text-slate-500',
    value: 'text-orange-300',
    connector: 'text-orange-300/40',
    iconBg: 'bg-white/5',
    ring: 'border-orange-300/25',
  },
  storyboard: {
    label: '故事板',
    hint: '分镜卡片与编号，适合案例、历史和对比',
    shell: 'rounded-xl border border-zinc-200 bg-[#fbfaf7] p-3 text-zinc-800',
    node: 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-300',
    active:
      'border-violet-400 bg-violet-50 text-zinc-900 shadow-[0_4px_18px_rgba(124,58,237,0.12)]',
    title: 'text-zinc-800',
    detail: 'text-zinc-500',
    value: 'text-violet-700',
    connector: 'text-violet-300',
    iconBg: 'bg-black/[0.03]',
    ring: 'border-violet-200',
  },
};

export function resolveDemoStyle(demo: LessonDemo): VisualStyle {
  if (demo.style && visualStyleOptions.includes(demo.style)) return demo.style;
  const skill = resolveDemoSkill(demo);
  const text = `${demo.title}${demo.caption}${demo.steps
    .map((step) => `${step.title}${step.detail}`)
    .join('')}`;
  if (skill === 'layers' || skill === 'anatomy') return 'cutaway';
  if (/案例|历史|故事|演变|对比|分类/.test(text)) return 'storyboard';
  if (skill === 'cause-effect' || skill === 'wave' || demo.kind === 'principle') {
    return 'whiteboard';
  }
  return 'technical-line';
}
