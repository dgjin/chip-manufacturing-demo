import type { CSSProperties } from 'react';
import { demoIconMap } from '@/components/learning/demoVisuals';
import type { DemoKind, LessonDemoStep, VisualSkill } from '@/types/learning';
import { visualSkillMeta } from '@/lib/visualSkills';

export function DemoSkillDiagram({
  skill,
  kind,
  steps,
  activeStep,
  onSelectStep,
}: {
  skill: VisualSkill;
  kind: DemoKind;
  steps: LessonDemoStep[];
  activeStep: number;
  onSelectStep: (index: number) => void;
}) {
  const layout = visualSkillMeta[skill]?.layout ?? 'flow';
  const activeClass =
    kind === 'process'
      ? 'border-cyan-300/60 bg-cyan-400/10 text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.12)]'
      : 'border-violet-300/60 bg-violet-500/10 text-violet-100 shadow-[0_0_20px_rgba(139,92,246,0.14)]';

  if (layout === 'layers') {
    return (
      <div className="mx-auto w-full max-w-xl space-y-1.5" aria-label="分层结构演示">
        {steps.map((step, index) => {
          const Icon = demoIconMap[step.icon] ?? demoIconMap.circle;
          const active = index === activeStep;
          return (
            <button
              key={`${step.title}-${index}`}
              type="button"
              onClick={() => onSelectStep(index)}
              aria-label={`第 ${index + 1} 层：${step.title}`}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                active
                  ? activeClass
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25'
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/5">
                <Icon size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold leading-4">{step.title}</span>
                <span className="block truncate text-[9px] leading-4 text-slate-500">
                  {step.detail}
                </span>
              </span>
              {step.value ? (
                <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                  {step.value}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }

  if (layout === 'cycle') {
    return (
      <div className="relative mx-auto h-[214px] w-[214px]" aria-label="循环演示">
        <span className="absolute inset-7 rounded-full border border-dashed border-white/15" />
        {steps.map((step, index) => {
          const Icon = demoIconMap[step.icon] ?? demoIconMap.circle;
          const angle = (index / steps.length) * Math.PI * 2 - Math.PI / 2;
          const active = index === activeStep;
          const style: CSSProperties = {
            left: `${50 + Math.cos(angle) * 39}%`,
            top: `${50 + Math.sin(angle) * 39}%`,
            transform: 'translate(-50%, -50%)',
          };
          return (
            <button
              key={`${step.title}-${index}`}
              type="button"
              onClick={() => onSelectStep(index)}
              style={style}
              aria-label={`第 ${index + 1} 步：${step.title}`}
              className={`absolute flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                active
                  ? activeClass
                  : 'border-white/15 bg-[#0b1424] text-slate-400 hover:border-white/30'
              }`}
            >
              <Icon size={16} />
            </button>
          );
        })}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
          <span className="text-[9px] uppercase tracking-[0.18em] text-slate-500">
            {activeStep + 1} / {steps.length}
          </span>
          <span className="mt-1 text-[11px] font-semibold leading-4 text-slate-200">
            {steps[activeStep]?.title}
          </span>
          {steps[activeStep]?.value ? (
            <span className="mt-1 font-mono text-[9px] text-slate-500">
              {steps[activeStep].value}
            </span>
          ) : null}
        </div>
      </div>
    );
  }

  if (layout === 'grid') {
    return (
      <div className="mx-auto w-full max-w-xl" aria-label="对比/分类演示">
        {skill === 'hierarchy' ? (
          <p className="mb-1.5 text-center text-[9px] text-slate-500">
            按类别归到同一层级，点击卡片查看
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {steps.map((step, index) => {
            const Icon = demoIconMap[step.icon] ?? demoIconMap.circle;
            const active = index === activeStep;
            return (
              <button
                key={`${step.title}-${index}`}
                type="button"
                onClick={() => onSelectStep(index)}
                className={`flex min-h-[54px] flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? activeClass
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Icon size={13} />
                  <span className="line-clamp-1 text-[10px] font-semibold">{step.title}</span>
                </span>
                <span className="line-clamp-2 text-[9px] leading-4 text-slate-500">
                  {step.detail}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl overflow-x-auto pb-1" aria-label="流程演示">
      <div className="flex min-w-max items-stretch justify-center gap-1">
        {steps.map((step, index) => {
          const Icon = demoIconMap[step.icon] ?? demoIconMap.circle;
          const active = index === activeStep;
          return (
            <div key={`${step.title}-${index}`} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectStep(index)}
                className={`flex w-[92px] flex-col items-center gap-1.5 rounded-xl border px-1.5 py-2 text-center transition-colors ${
                  active
                    ? activeClass
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5">
                  <Icon size={15} />
                </span>
                <span className="line-clamp-2 min-h-6 text-[10px] font-semibold leading-3">
                  {step.title}
                </span>
                {step.value ? (
                  <span className="line-clamp-1 font-mono text-[8px] text-slate-500">
                    {step.value}
                  </span>
                ) : null}
              </button>
              {index < steps.length - 1 ? (
                <span
                  className={`text-sm ${skill === 'cause-effect' ? 'text-violet-400/60' : 'text-slate-600'}`}
                  aria-hidden="true"
                >
                  →
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
