import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Pause, Play, RotateCcw } from 'lucide-react';
import { DemoSkillDiagram } from '@/components/learning/DemoSkillDiagram';
import {
  resolveDemoSkill,
  resolveDemoStyle,
  visualSkillMeta,
  visualStyleMeta,
} from '@/lib/visualSkills';
import { aiApi } from '@/lib/learningApi';
import { visualStyleOptions } from '@/types/learning';
import type { LessonDemo, VisualRenderResult, VisualStyle } from '@/types/learning';

const STEP_MS = 4200;

const demoCopy = {
  principle: { label: '原理演示' },
  process: { label: '生产过程' },
} as const;

export function LessonDemoGallery({ demos }: { demos: LessonDemo[] }) {
  const [activeDemo, setActiveDemo] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const [restartKey, setRestartKey] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [styleOverride, setStyleOverride] = useState<VisualStyle | null>(null);
  const [threeD, setThreeD] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderResult, setRenderResult] = useState<VisualRenderResult | null>(null);
  const [renderError, setRenderError] = useState('');
  const [reducedMotion] = useState(
    () =>
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const demo = demos[activeDemo] ?? demos[0];
  const steps = demo?.steps ?? [];
  const step = steps[activeStep] ?? steps[0];
  const skill = resolveDemoSkill(demo);
  const skillMeta = visualSkillMeta[skill];
  const style = styleOverride ?? resolveDemoStyle(demo);
  const styleMeta = visualStyleMeta[style];

  useEffect(() => {
    if (!playing || reducedMotion || steps.length < 2) return;
    const timer = window.setTimeout(() => {
      setActiveStep((current) => (current + 1) % steps.length);
    }, STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, reducedMotion, activeDemo, activeStep, restartKey, steps.length]);

  if (!demo || !step) return null;

  const kind = demo.kind === 'process' ? 'process' : 'principle';
  const copy = demoCopy[kind];
  const isPrinciple = kind === 'principle';

  const selectDemo = (index: number) => {
    setActiveDemo(index);
    setStyleOverride(null);
    setThreeD(false);
    setActiveStep(0);
    setRestartKey((key) => key + 1);
    setPlaying(true);
  };

  const goToStep = (index: number) => {
    setActiveStep(((index % steps.length) + steps.length) % steps.length);
    setRestartKey((key) => key + 1);
    setPlaying(true);
  };

  const renderVideo = async () => {
    setRendering(true);
    setRenderError('');
    setRenderResult(null);
    try {
      const jobId = await aiApi.startVisualRender({
        ...demo,
        skill,
        style,
      });
      const started = Date.now();
      while (Date.now() - started < 120_000) {
        const job = await aiApi.getVisualJob(jobId);
        if (job.status === 'completed' && job.result) {
          setRenderResult(job.result);
          return;
        }
        if (job.status === 'failed' || job.status === 'cancelled') {
          throw new Error(job.error || '视频渲染失败，请稍后重试');
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      throw new Error('视频渲染超时，请稍后重试');
    } catch (error) {
      setRenderError(error instanceof Error ? error.message : '视频渲染失败，请稍后重试');
    } finally {
      setRendering(false);
    }
  };

  return (
    <section className="mt-10 overflow-hidden rounded-[22px] border border-zinc-800 bg-[#080d18] text-white">
      <style>{`
        .zd-grid {
          background-image: linear-gradient(rgba(148,163,184,.09) 1px, transparent 1px),
            linear-gradient(90deg, rgba(148,163,184,.09) 1px, transparent 1px);
          background-size: 32px 32px;
          mask-image: radial-gradient(circle at 50% 45%, #000 10%, transparent 78%);
        }
        .zd-ring {
          position: absolute;
          inset: 0;
          margin: auto;
          height: 112px;
          width: 112px;
          border-radius: 9999px;
          border: 1px solid rgba(167,139,250,.45);
          animation: zd-ring 4.2s ease-out infinite;
        }
        .zd-ring-delay { animation-delay: 2.1s; }
        @keyframes zd-ring {
          0% { transform: scale(.62); opacity: .75; }
          100% { transform: scale(1.65); opacity: 0; }
        }
        .zd-flow {
          animation: zd-flow 1.6s linear infinite;
        }
        @keyframes zd-flow {
          to { stroke-dashoffset: -32; }
        }
        .zd-float { animation: zd-float 4.2s ease-in-out infinite; }
        .zd-spin { animation: zd-spin 10s linear infinite; }
        .zd-spin-slow { animation: zd-spin 16s linear infinite; }
        @keyframes zd-spin { to { transform: rotate(360deg); } }
        .zd-sway { animation: zd-sway 3.2s ease-in-out infinite; }
        @keyframes zd-sway {
          0%, 100% { transform: translateX(-2px); }
          50% { transform: translateX(2px); }
        }
        .zd-bounce { animation: zd-bounce 2.6s ease-in-out infinite; }
        @keyframes zd-bounce {
          0%, 100% { transform: translateY(0); }
          45% { transform: translateY(-5px); }
        }
        .zd-flicker { animation: zd-flicker 2.4s ease-in-out infinite; }
        @keyframes zd-flicker {
          0%, 100% { opacity: .75; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.06); }
        }
        .zd-wiggle { animation: zd-wiggle 3.4s ease-in-out infinite; }
        @keyframes zd-wiggle {
          0%, 100% { transform: rotate(-5deg); }
          50% { transform: rotate(5deg); }
        }
        .zd-pulse { animation: zd-pulse 2.8s ease-in-out infinite; }
        @keyframes zd-pulse {
          0%, 100% { transform: scale(1); opacity: .8; }
          50% { transform: scale(1.08); opacity: 1; }
        }
        @keyframes zd-float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        .zd-enter { animation: zd-enter .45s ease-out both; }
        @keyframes zd-enter {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: none; }
        }
        .zd-progress {
          transform-origin: left;
          animation-name: zd-progress;
          animation-timing-function: linear;
          animation-fill-mode: forwards;
        }
        @keyframes zd-progress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        .zd-particle { animation: zd-drift 6s ease-in-out infinite; }
        @keyframes zd-drift {
          0%, 100% { transform: translate3d(0, 0, 0); opacity: .15; }
          50% { transform: translate3d(0, -16px, 0); opacity: .85; }
        }
        @media (prefers-reduced-motion: reduce) {
          .zd-ring, .zd-flow, .zd-float, .zd-spin, .zd-spin-slow, .zd-sway, .zd-bounce, .zd-flicker, .zd-wiggle, .zd-pulse, .zd-enter, .zd-particle, .zd-progress { animation: none !important; }
        }
      `}</style>

      <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300">
            <Film size={18} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold">原理与流程演示</h2>
              <span className="rounded-full bg-cyan-300/10 px-2 py-0.5 text-[9px] font-semibold text-cyan-300">
                AI 生成动画
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              按步骤观察原理与生产过程，关键参数同步出现
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {skill === 'layers' || skill === 'anatomy' ? (
            <button
              type="button"
              onClick={() => setThreeD((value) => !value)}
              aria-pressed={threeD}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              {threeD ? '平面剖面' : '3D 剖面'}
            </button>
          ) : null}
          <label htmlFor="demo-style" className="sr-only">
            演示风格
          </label>
          <select
            id="demo-style"
            value={style}
            onChange={(event) => setStyleOverride(event.target.value as VisualStyle)}
            className="h-9 rounded-lg border border-white/10 bg-[#0d1526] px-2 text-[11px] text-slate-300 outline-none focus:border-cyan-300/50"
          >
            {visualStyleOptions.map((option) => (
              <option key={option} value={option}>
                {visualStyleMeta[option].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void renderVideo()}
            disabled={rendering}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            {rendering ? '渲染中…' : '导出视频'}
          </button>
          <button
            type="button"
            onClick={() => setPlaying((value) => !value)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={playing ? '暂停演示动画' : '播放演示动画'}
            aria-pressed={!playing}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing ? '暂停' : '播放'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveStep(0);
              setRestartKey((key) => key + 1);
              setPlaying(true);
            }}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <RotateCcw size={13} />
            重播
          </button>
        </div>
      </div>

      {renderError ? (
        <p className="border-b border-red-400/20 bg-red-500/10 px-5 py-2 text-[11px] text-red-200 sm:px-6">
          {renderError}
        </p>
      ) : null}
      {renderResult ? (
        <p className="border-b border-emerald-400/20 bg-emerald-500/10 px-5 py-2 text-[11px] text-emerald-200 sm:px-6">
          视频已生成（
          {renderResult.cached
            ? '命中缓存'
            : `${Math.round((renderResult.durationMs || 0) / 1000)} 秒`}
          ）。
          <a
            href={renderResult.url}
            target="_blank"
            rel="noreferrer"
            className="ml-2 font-semibold text-white underline underline-offset-2"
          >
            打开视频
          </a>
        </p>
      ) : null}

      {demos.length > 1 && (
        <div className="flex gap-2 border-b border-white/10 px-5 py-3 sm:px-6" role="tablist">
          {demos.map((item, index) => {
            const itemKind = item.kind === 'process' ? 'process' : 'principle';
            return (
              <button
                key={`${item.kind}-${item.title}`}
                type="button"
                role="tab"
                aria-selected={activeDemo === index}
                onClick={() => selectDemo(index)}
                className={`min-h-11 flex-1 rounded-xl px-3 py-2 text-left transition-colors ${
                  activeDemo === index
                    ? 'bg-violet-500 text-white'
                    : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span
                  className={`block text-[9px] font-bold uppercase tracking-[0.16em] ${
                    activeDemo === index ? 'text-violet-100' : 'text-slate-500'
                  }`}
                >
                  {demoCopy[itemKind].label}
                </span>
                <span className="mt-0.5 block truncate text-[11px] font-semibold">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className={`relative mx-5 mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0a1220] sm:mx-6 ${
          playing ? '' : 'paused-animation'
        }`}
      >
        <div className="absolute inset-x-0 top-0 z-20 h-0.5 bg-white/5">
          <div
            key={`${activeDemo}-${activeStep}-${restartKey}`}
            className={`zd-progress h-full ${
              isPrinciple
                ? 'bg-gradient-to-r from-violet-400 to-fuchsia-300'
                : 'bg-gradient-to-r from-cyan-300 to-emerald-300'
            }`}
            style={{
              animationDuration: `${STEP_MS}ms`,
              animationPlayState: playing ? 'running' : 'paused',
            }}
          />
        </div>
        <div className="zd-grid pointer-events-none absolute inset-0 opacity-70" />
        <div
          className={`pointer-events-none absolute -left-24 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full blur-3xl ${
            isPrinciple ? 'bg-violet-500/20' : 'bg-cyan-400/15'
          }`}
        />
        <div
          className={`pointer-events-none absolute -right-24 top-1/2 h-64 w-64 -translate-y-1/2 rounded-full blur-3xl ${
            isPrinciple ? 'bg-fuchsia-400/10' : 'bg-emerald-400/10'
          }`}
        />
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-70"
          viewBox="0 0 800 400"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path
            d="M30 330 C 210 120, 590 120, 770 330"
            fill="none"
            stroke={isPrinciple ? 'rgba(167,139,250,.3)' : 'rgba(34,211,238,.26)'}
            strokeWidth="1.2"
            strokeDasharray="5 10"
            className="zd-flow"
          />
          <path
            d="M30 356 C 230 190, 570 190, 770 356"
            fill="none"
            stroke={isPrinciple ? 'rgba(232,121,249,.16)' : 'rgba(52,211,153,.14)'}
            strokeWidth="1"
            strokeDasharray="4 12"
            className="zd-flow"
            style={{ animationDuration: '2.2s' }}
          />
        </svg>
        {Array.from({ length: 8 }).map((_, index) => (
          <span
            key={index}
            className="zd-particle pointer-events-none absolute h-[3px] w-[3px] rounded-full bg-violet-200/70"
            style={{
              left: `${12 + index * 11}%`,
              top: `${22 + (index % 3) * 20}%`,
              animationDelay: `${index * 0.45}s`,
            }}
          />
        ))}

        <div className="relative z-10 flex flex-col items-center px-6 pb-6 pt-8 text-center">
          <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em]">
            <span className={isPrinciple ? 'text-violet-300' : 'text-cyan-300'}>{copy.label}</span>
            <span className="text-slate-600">/</span>
            <span className="text-slate-500">
              {String(activeStep + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-semibold normal-case tracking-normal text-slate-300">
              {skillMeta.label} · {styleMeta.label}
            </span>
          </div>

          <div className="relative z-10 mt-4 w-full px-1">
            <DemoSkillDiagram
              skill={skill}
              style={style}
              steps={steps}
              activeStep={activeStep}
              onSelectStep={goToStep}
              ariaLabel={demo.visualBrief?.altText || demo.caption}
              threeD={threeD}
            />
          </div>

          <div
            key={`${activeDemo}-${activeStep}`}
            className="zd-enter mt-5 flex flex-col items-center"
          >
            <h3 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              {step.title}
            </h3>
            {step.value ? (
              <span className="mt-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-slate-300">
                {step.value}
              </span>
            ) : null}
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-400">{step.detail}</p>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/10 bg-black/20 px-3 py-3 sm:px-5">
          <div className="flex items-start gap-1">
            {steps.map((item, index) => (
              <button
                key={`${item.title}-${index}`}
                type="button"
                onClick={() => goToStep(index)}
                className="group flex min-w-0 flex-1 flex-col items-center gap-2"
                aria-label={`跳到第 ${index + 1} 步：${item.title}`}
              >
                <span className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <span
                    className={`block h-full rounded-full transition-all ${
                      index < activeStep
                        ? 'w-full bg-violet-400/60'
                        : index === activeStep
                          ? 'w-full bg-violet-400'
                          : 'w-0'
                    }`}
                  />
                </span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold transition-colors ${
                    index === activeStep
                      ? 'border-violet-300 bg-violet-400 text-[#120a24]'
                      : index < activeStep
                        ? 'border-violet-400/40 text-violet-200'
                        : 'border-white/10 text-slate-500 group-hover:border-white/25'
                  }`}
                >
                  {index + 1}
                </span>
                <span
                  className={`line-clamp-1 text-[9px] leading-3 sm:text-[10px] ${
                    index === activeStep ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {item.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs leading-6 text-slate-400">
          <span className="mr-2 font-semibold text-slate-200">{demo.title}</span>
          {demo.caption}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => goToStep(activeStep - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="上一步"
          >
            <ChevronLeft size={14} />
          </button>
          <span className="min-w-12 text-center font-mono text-[10px] text-slate-500">
            {activeStep + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={() => goToStep(activeStep + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="下一步"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </section>
  );
}
