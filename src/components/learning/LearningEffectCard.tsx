import { ArrowUpRight, BarChart3, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LearningEffectCourse } from '@/types/learning';

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function LearningEffectCard({ effect }: { effect: LearningEffectCourse[] }) {
  if (!effect.length) return null;
  return (
    <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
            Learning effect
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-bold">
            <BarChart3 size={17} className="text-violet-500" />
            学习效果对照
          </h2>
          <p className="mt-1 text-[11px] leading-5 text-zinc-400">
            放置测作为基线，课程首答正确率作为后测；这是前后对照，不是随机实验，不能证明因果。
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {effect.map((item) => (
          <div
            key={item.courseId}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-100 px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-700">{item.title}</p>
              <p className="mt-0.5 text-[10px] text-zinc-400">
                {item.placement
                  ? `放置测 ${item.placement.score}/${item.placement.total}`
                  : '还没有放置测基线'}
                {' · '}
                {item.attempts ? `${item.attempts} 道首答题` : '还没有课程作答'}
              </p>
            </div>
            <div className="flex items-center gap-4 text-right">
              <div>
                <p className="font-mono text-xs font-semibold text-zinc-500">
                  {item.placement ? percent(item.placement.rate) : '—'}
                </p>
                <p className="text-[9px] text-zinc-400">基线</p>
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-zinc-700">
                  {item.attempts ? percent(item.accuracy) : '—'}
                </p>
                <p className="text-[9px] text-zinc-400">首答</p>
              </div>
              <div className="w-14">
                {item.delta === null ? (
                  <Minus size={14} className="ml-auto text-zinc-300" />
                ) : item.delta >= 0 ? (
                  <span className="flex items-center justify-end gap-0.5 font-mono text-xs font-bold text-emerald-600">
                    <TrendingUp size={13} />+{Math.round(item.delta * 100)}
                  </span>
                ) : (
                  <span className="flex items-center justify-end gap-0.5 font-mono text-xs font-bold text-amber-600">
                    <TrendingDown size={13} />
                    {Math.round(item.delta * 100)}
                  </span>
                )}
                <p className="text-[9px] text-zinc-400">变化</p>
              </div>
            </div>
            {!item.placement ? (
              <Link
                to={`/placement/${item.courseId}`}
                className="flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-violet-600 hover:text-violet-800"
              >
                做放置测
                <ArrowUpRight size={11} />
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
