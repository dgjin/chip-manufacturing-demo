import type { CSSProperties } from 'react';
import { demoIconMap } from '@/components/learning/demoVisuals';
import type { LessonDemoStep, VisualSkill, VisualStyle } from '@/types/learning';
import { visualSkillMeta, visualStyleMeta } from '@/lib/visualSkills';

export function DemoSkillDiagram({
  skill,
  style,
  steps,
  activeStep,
  onSelectStep,
  ariaLabel,
  threeD = false,
}: {
  skill: VisualSkill;
  style: VisualStyle;
  steps: LessonDemoStep[];
  activeStep: number;
  onSelectStep: (index: number) => void;
  ariaLabel?: string;
  threeD?: boolean;
}) {
  const layout = visualSkillMeta[skill]?.layout ?? 'flow';
  const theme = visualStyleMeta[style] ?? visualStyleMeta['technical-line'];
  const shell = `${theme.shell} ${layout === 'flow' ? 'overflow-x-auto pb-1' : ''}`;

  if (layout === 'layers') {
    return (
      <div className={shell} role="group" aria-label={ariaLabel || '分层结构演示'}>
        <div
          className="mx-auto w-full max-w-xl space-y-1.5"
          style={threeD ? { perspective: '900px' } : undefined}
        >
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
                  active ? theme.active : theme.node
                }`}
                style={
                  threeD
                    ? {
                        transform: `rotateX(7deg) rotateY(-11deg) translateZ(${active ? 26 : index * 3}px)`,
                        boxShadow: active
                          ? '0 18px 30px rgba(0,0,0,.28)'
                          : '0 8px 16px rgba(0,0,0,.16)',
                      }
                    : undefined
                }
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${theme.iconBg}`}
                >
                  <Icon size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[10px] font-semibold leading-4 ${theme.title}`}>
                    {step.title}
                  </span>
                  <span className={`block truncate text-[9px] leading-4 ${theme.detail}`}>
                    {step.detail}
                  </span>
                </span>
                {step.value ? (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] ${theme.iconBg} ${theme.value}`}
                  >
                    {step.value}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (layout === 'cycle') {
    return (
      <div className={shell} role="group" aria-label={ariaLabel || '循环演示'}>
        <div className="relative mx-auto h-[214px] w-[214px]">
          <span className={`absolute inset-7 rounded-full border border-dashed ${theme.ring}`} />
          {steps.map((step, index) => {
            const Icon = demoIconMap[step.icon] ?? demoIconMap.circle;
            const angle = (index / steps.length) * Math.PI * 2 - Math.PI / 2;
            const active = index === activeStep;
            const position: CSSProperties = {
              left: `${50 + Math.cos(angle) * 39}%`,
              top: `${50 + Math.sin(angle) * 39}%`,
              transform: 'translate(-50%, -50%)',
            };
            return (
              <button
                key={`${step.title}-${index}`}
                type="button"
                onClick={() => onSelectStep(index)}
                style={position}
                aria-label={`第 ${index + 1} 步：${step.title}`}
                className={`absolute flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  active ? theme.active : theme.node
                }`}
              >
                <Icon size={16} />
              </button>
            );
          })}
          <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
            <span className={`text-[9px] uppercase tracking-[0.18em] ${theme.detail}`}>
              {activeStep + 1} / {steps.length}
            </span>
            <span className={`mt-1 text-[11px] font-semibold leading-4 ${theme.title}`}>
              {steps[activeStep]?.title}
            </span>
            {steps[activeStep]?.value ? (
              <span className={`mt-1 font-mono text-[9px] ${theme.value}`}>
                {steps[activeStep].value}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (layout === 'grid') {
    return (
      <div className={shell} role="group" aria-label={ariaLabel || '对比/分类演示'}>
        <div className="mx-auto w-full max-w-xl">
          {skill === 'hierarchy' ? (
            <p className={`mb-1.5 text-center text-[9px] ${theme.detail}`}>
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
                    active ? theme.active : theme.node
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Icon size={13} />
                    <span className={`line-clamp-1 text-[10px] font-semibold ${theme.title}`}>
                      {step.title}
                    </span>
                  </span>
                  <span className={`line-clamp-2 text-[9px] leading-4 ${theme.detail}`}>
                    {step.detail}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={shell} role="group" aria-label={ariaLabel || '流程演示'}>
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
                  active ? theme.active : theme.node
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.iconBg}`}
                >
                  <Icon size={15} />
                </span>
                <span
                  className={`line-clamp-2 min-h-6 text-[10px] font-semibold leading-3 ${theme.title}`}
                >
                  {step.title}
                </span>
                {step.value ? (
                  <span className={`line-clamp-1 font-mono text-[8px] ${theme.value}`}>
                    {step.value}
                  </span>
                ) : null}
              </button>
              {index < steps.length - 1 ? (
                <span className={`text-sm ${theme.connector}`} aria-hidden="true">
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
