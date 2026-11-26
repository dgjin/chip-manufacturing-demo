import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { learningApi } from '@/lib/learningApi';
import type { QuizAttemptResult, ReviewItem } from '@/types/learning';

export function ReviewPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [answered, setAnswered] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    learningApi
      .getDueReviews()
      .then((due) => {
        if (!cancelled) setItems(due);
      })
      .catch((reason) => {
        if (cancelled) return;
        setItems([]);
        setError(reason instanceof Error ? reason.message : '读取复习计划失败');
      });
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  useEffect(() => {
    startedAt.current = Date.now();
  }, [index, items]);

  if (!user) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Spaced review
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.04em]">今日复习</h1>
        <section className="mt-8 rounded-[26px] bg-zinc-950 p-7 text-white sm:p-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-lime-300">
            <RotateCcw size={21} />
          </span>
          <h2 className="mt-6 text-2xl font-bold tracking-tight">登录后，错题会自己回来找你。</h2>
          <p className="mt-3 max-w-lg text-sm leading-7 text-zinc-400">
            每次测验的首答都会被记录，系统按 FSRS
            根据回忆难度安排下次复习。匿名可以学习，但不会保存复习计划。
          </p>
          <Link
            to="/auth?from=%2Freview"
            className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-lime-300 px-5 text-sm font-semibold text-zinc-950 hover:bg-lime-200"
          >
            登录 / 注册
            <ArrowRight size={16} />
          </Link>
        </section>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <h1 className="text-3xl font-bold tracking-[-0.03em]">今日复习</h1>
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <p className="text-sm font-semibold text-amber-900">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError('');
              setReloadKey((key) => key + 1);
            }}
            className="mt-4 h-10 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white"
          >
            重新读取
          </button>
        </div>
      </div>
    );
  }

  if (!items) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <h1 className="text-3xl font-bold tracking-[-0.03em]">今日复习</h1>
        <p className="mt-6 text-sm text-zinc-500">正在读取今天到期的内容…</p>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Spaced review
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-0.03em]">今日复习</h1>
        <section className="mt-8 overflow-hidden rounded-[26px] border border-zinc-200 bg-white p-7 sm:p-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime-100 text-lime-700">
            <CheckCircle2 size={22} />
          </span>
          <h2 className="mt-6 text-2xl font-bold tracking-tight">今天没有到期内容。</h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-zinc-500">
            完成一节测验后，首答错误的题目会在第二天回来，答对的题目会逐步拉长到 3、7、21、45
            天。你也可以先继续学新内容。
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/library"
              className="flex h-11 items-center gap-2 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white"
            >
              去内容库
              <ArrowRight size={15} />
            </Link>
            <Link
              to="/progress"
              className="flex h-11 items-center gap-2 rounded-xl border border-zinc-200 px-5 text-sm font-semibold text-zinc-600"
            >
              看学习统计
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Spaced review
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-0.03em]">今天的复习完成了</h1>
        <section className="mt-8 rounded-[26px] bg-zinc-950 p-7 text-white sm:p-9">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-lime-300">
            <Sparkles size={21} />
          </span>
          <p className="mt-6 text-sm text-zinc-400">本次复习</p>
          <p className="mt-1 text-4xl font-bold tracking-tight">
            {correct}
            <span className="ml-2 text-base font-medium text-zinc-500">/ {answered} 题答对</span>
          </p>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            答错的题已经排进下一次复习。隔几天再想起来，比现在连着刷更有效。
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/"
              className="flex h-11 items-center gap-2 rounded-xl bg-lime-300 px-5 text-sm font-semibold text-zinc-950"
            >
              回到首页
              <ArrowRight size={15} />
            </Link>
            <button
              type="button"
              onClick={() => {
                setFinished(false);
                setIndex(0);
                setSelected(null);
                setResult(null);
                setAnswered(0);
                setCorrect(0);
                setReloadKey((key) => key + 1);
              }}
              className="flex h-11 items-center gap-2 rounded-xl border border-white/15 px-5 text-sm font-semibold text-white hover:bg-white/10"
            >
              再读一次
            </button>
          </div>
        </section>
      </div>
    );
  }

  const item = items[index];
  const submit = async () => {
    if (selected === null || submitting || result) return;
    setSubmitting(true);
    try {
      const response = await learningApi.recordAttempt({
        courseId: item.courseId,
        lessonId: item.lessonId,
        itemIndex: item.itemIndex,
        selectedIndex: selected,
        durationMs: Date.now() - (startedAt.current ?? Date.now()),
        source: 'review',
      });
      setResult(response);
      setAnswered((value) => value + 1);
      if (response.correct) setCorrect((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '提交失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (index + 1 >= items.length) {
      setFinished(true);
      return;
    }
    setIndex((value) => value + 1);
    setSelected(null);
    setResult(null);
    startedAt.current = Date.now();
  };

  return (
    <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
            Spaced review
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em]">今日复习</h1>
          <p className="mt-2 text-sm text-zinc-500">按间隔回来做一次提取，比重新读一遍更有用。</p>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-zinc-500 ring-1 ring-zinc-200">
          <Clock3 size={13} />第 {index + 1} / {items.length} 题
        </span>
      </div>

      <section className="mt-6 overflow-hidden rounded-[22px] border border-violet-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-100 bg-[#faf8ff] px-5 py-4 sm:px-7">
          <div>
            <p className="text-[11px] font-semibold text-violet-700">{item.courseTitle}</p>
            <p className="mt-0.5 text-xs text-zinc-500">{item.lessonTitle}</p>
          </div>
          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-zinc-500 ring-1 ring-zinc-200">
            已复习 {item.reps ?? item.box} 次
          </span>
        </div>

        <fieldset className="p-5 sm:p-7">
          {item.objectives?.[item.objectiveIndex ?? 0] && (
            <p className="mb-3 text-[11px] font-medium text-violet-600">
              对应目标：{item.objectives[item.objectiveIndex ?? 0]}
            </p>
          )}
          <legend className="w-full text-base font-semibold leading-7 text-zinc-900">
            {item.question}
          </legend>
          <div className="mt-5 space-y-2.5">
            {item.options.map((option, optionIndex) => {
              const chosen = selected === optionIndex;
              const correct = Boolean(result) && optionIndex === result?.correctIndex;
              const wrong = Boolean(result) && chosen && !result?.correct;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={Boolean(result) || submitting}
                  onClick={() => setSelected(optionIndex)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    correct
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : wrong
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : chosen
                          ? 'border-violet-400 bg-violet-50 text-violet-900'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-200'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                      correct
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : wrong
                          ? 'border-red-400 bg-red-400 text-white'
                          : chosen
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-zinc-300 text-zinc-400'
                    }`}
                  >
                    {correct ? (
                      <Check size={13} />
                    ) : wrong ? (
                      <X size={13} />
                    ) : (
                      String.fromCharCode(65 + optionIndex)
                    )}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>

          {result ? (
            <div
              className={`mt-5 rounded-xl p-4 ${result.correct ? 'bg-emerald-100/70' : 'bg-amber-100/70'}`}
            >
              <p
                className={`text-sm font-bold ${result.correct ? 'text-emerald-900' : 'text-amber-900'}`}
              >
                {result.correct ? '答对了' : '这次没答对'}
              </p>
              <p className="mt-1.5 text-sm leading-6 text-zinc-600">{result.explanation}</p>
              <p className="mt-2 text-[11px] text-zinc-500">
                {result.correct
                  ? `下次复习时间已顺延到 ${
                      result.dueAt
                        ? new Date(result.dueAt).toLocaleString('zh-CN', {
                            month: 'numeric',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '稍后'
                    }。`
                  : '这道题明天会再出现一次。'}
              </p>
              <button
                type="button"
                onClick={next}
                className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-violet-700"
              >
                {index + 1 >= items.length ? '查看本次结果' : '下一题'}
                <ChevronRight size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void submit()}
              disabled={selected === null || submitting}
              className="mt-5 h-11 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
            >
              {submitting ? '正在记录…' : '提交答案'}
            </button>
          )}
        </fieldset>
      </section>

      <p className="mt-4 text-center text-[11px] text-zinc-400">
        复习记录会自动更新，不需要手动标记完成。
      </p>
    </div>
  );
}
