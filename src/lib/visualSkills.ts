import type { LessonDemo, VisualSkill } from '@/types/learning';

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
