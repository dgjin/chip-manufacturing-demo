import { ArrowUpRight, Check, Circle, Play, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LearningGraph, LearningGraphLesson } from '@/types/learning';

const statusLabels: Record<LearningGraphLesson['status'], string> = {
  completed: '已完成',
  in_progress: '进行中',
  not_started: '未开始',
};

function statusClass(status: LearningGraphLesson['status']) {
  if (status === 'completed') return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  if (status === 'in_progress') return 'border-violet-300 bg-violet-50 text-violet-700';
  return 'border-zinc-200 bg-white text-zinc-400';
}

export function LearningMap({ graph }: { graph: LearningGraph }) {
  const active = graph.courses.filter((course) => course.progress < 100).slice(0, 4);
  if (!active.length) {
    return (
      <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
          Learning map
        </p>
        <h2 className="mt-1 text-lg font-bold">学习地图</h2>
        <p className="mt-3 text-sm text-zinc-400">
          完成一节后，这里会显示章节之间的先后关系和你的掌握证据。
        </p>
      </section>
    );
  }
  return (
    <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
            Learning map
          </p>
          <h2 className="mt-1 text-lg font-bold">学习地图</h2>
          <p className="mt-1 text-[11px] leading-5 text-zinc-400">
            节点是章节，连线是先修顺序；颜色和百分比来自完成度、首答与复习记录。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500">
          <span className="rounded-full bg-emerald-50 px-2 py-1 text-emerald-700">
            已掌握 {graph.totals.mastered}
          </span>
          <span className="rounded-full bg-violet-50 px-2 py-1 text-violet-700">
            待复习 {graph.totals.dueReviews}
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {active.map((course) => (
          <div key={course.id}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-700">{course.title}</p>
                <p className="mt-0.5 text-[10px] text-zinc-400">
                  {course.category} · {course.progress}%
                </p>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                {course.lessons.length} 节
              </span>
            </div>
            <div className="overflow-x-auto pb-1">
              <div className="flex min-w-max items-start gap-0.5">
                {course.lessons.map((lesson, index) => (
                  <div key={lesson.id} className="flex items-start">
                    {index > 0 ? (
                      <span
                        className={`mt-4 h-px w-5 ${lesson.status === 'not_started' ? 'bg-zinc-200' : 'bg-violet-300'}`}
                        aria-hidden="true"
                      />
                    ) : null}
                    <Link
                      to={`/learn/${course.id}/${lesson.id}`}
                      className="group flex w-[104px] flex-col items-center gap-1.5 rounded-xl px-1 py-1 text-center hover:bg-zinc-50"
                      title={`${lesson.title} · ${statusLabels[lesson.status]} · 掌握 ${lesson.mastery}%`}
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full border text-[11px] font-bold ${statusClass(lesson.status)}`}
                      >
                        {lesson.status === 'completed' ? (
                          <Check size={15} />
                        ) : lesson.status === 'in_progress' ? (
                          <Play size={13} />
                        ) : (
                          <Circle size={13} />
                        )}
                      </span>
                      <span className="line-clamp-2 min-h-7 text-[10px] font-semibold leading-3.5 text-zinc-600 group-hover:text-violet-700">
                        {lesson.title}
                      </span>
                      <span className="text-[9px] text-zinc-400">
                        {lesson.mastery > 0
                          ? `掌握 ${lesson.mastery}%`
                          : statusLabels[lesson.status]}
                      </span>
                      {lesson.dueReviews > 0 ? (
                        <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] font-semibold text-amber-700">
                          <RotateCcw size={8} />
                          {lesson.dueReviews} 待复习
                        </span>
                      ) : null}
                    </Link>
                  </div>
                ))}
                <Link
                  to={`/learn/${course.id}/${course.lessons[0].id}`}
                  className="mt-2 flex h-8 items-center gap-1 rounded-lg px-2 text-[10px] font-semibold text-zinc-400 hover:text-violet-700"
                >
                  打开
                  <ArrowUpRight size={11} />
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
