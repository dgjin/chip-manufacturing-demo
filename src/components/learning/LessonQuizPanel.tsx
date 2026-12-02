import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  ListChecks,
  RotateCcw,
  X,
} from 'lucide-react';
import type { Lesson } from '@/types/learning';

interface AnswerState {
  selected: number | null;
  selectedSet: number[];
  orderPicks: number[];
  submitted: boolean;
  attempts: number;
  firstCorrect: boolean | null;
}

function initialAnswers(count: number): AnswerState[] {
  return Array.from({ length: count }, () => ({
    selected: null,
    selectedSet: [],
    orderPicks: [],
    submitted: false,
    attempts: 0,
    firstCorrect: null,
  }));
}

export function LessonQuizPanel({
  lesson,
  completed,
  canSaveProgress,
  onComplete,
  onAttempt,
}: {
  lesson: Lesson;
  completed: boolean;
  canSaveProgress: boolean;
  onComplete: () => void;
  onAttempt: (
    itemIndex: number,
    selectedIndex: number,
    durationMs: number,
    selectedIndexes?: number[]
  ) => void;
}) {
  const items = lesson.quizItems?.length ? lesson.quizItems : [lesson.quiz];
  const [answers, setAnswers] = useState<AnswerState[]>(() => initialAnswers(items.length));
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [index, setIndex] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const startedAt = useRef<number | null>(null);

  const item = items[index];
  const answer = answers[index];
  const isMulti = Array.isArray(item.correctIndexes) && item.correctIndexes.length > 0;
  const isOrder = Array.isArray(item.correctOrder) && item.correctOrder.length > 0;
  const expectedSet = isMulti ? (item.correctIndexes as number[]) : [item.correctIndex];
  const picked = isOrder
    ? answer.orderPicks
    : isMulti
      ? answer.selectedSet
      : answer.selected === null
        ? []
        : [answer.selected];
  // 每次重试换一种选项顺序，避免靠位置记住答案
  const displayOrder = useMemo(() => {
    const order = item.options.map((_, position) => position);
    let seed = (shuffleSeed + 1) * 31 + index * 17 + item.options.length;
    for (let i = order.length - 1; i > 0; i -= 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const j = seed % (i + 1);
      const swap = order[i];
      order[i] = order[j];
      order[j] = swap;
    }
    return order;
  }, [item, index, shuffleSeed]);

  const isCorrect =
    answer.submitted &&
    picked.length > 0 &&
    (isOrder
      ? picked.length === item.correctOrder?.length &&
        picked.every((value, position) => value === item.correctOrder?.[position])
      : [...picked].sort().join(',') === [...expectedSet].sort().join(','));
  const allSubmitted = answers.every((entry) => entry.submitted);
  const firstCorrectCount = answers.filter((entry) => entry.firstCorrect).length;
  useEffect(() => {
    startedAt.current = Date.now();
  }, [index]);

  const objective =
    lesson.objectives?.[item.objectiveIndex ?? -1] ??
    (lesson.objectives?.length === 1 ? lesson.objectives[0] : undefined);

  const selectOption = (optionIndex: number) => {
    if (answer.submitted) return;
    if (isOrder) {
      setAnswers((current) =>
        current.map((entry, entryIndex) =>
          entryIndex === index
            ? {
                ...entry,
                orderPicks: entry.orderPicks.includes(optionIndex)
                  ? entry.orderPicks.filter((value) => value !== optionIndex)
                  : [...entry.orderPicks, optionIndex],
              }
            : entry
        )
      );
      return;
    }
    if (isMulti) {
      setAnswers((current) =>
        current.map((entry, entryIndex) =>
          entryIndex === index
            ? {
                ...entry,
                selectedSet: entry.selectedSet.includes(optionIndex)
                  ? entry.selectedSet.filter((value) => value !== optionIndex)
                  : [...entry.selectedSet, optionIndex].sort((a, b) => a - b),
              }
            : entry
        )
      );
      return;
    }
    setAnswers((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, selected: optionIndex } : entry
      )
    );
  };

  const submit = () => {
    const picks = isMulti ? answer.selectedSet : answer.selected === null ? [] : [answer.selected];
    if (!picks.length || answer.submitted) return;
    const correct = [...picks].sort().join(',') === [...expectedSet].sort().join(',');
    const nextAnswers = answers.map((entry, entryIndex) =>
      entryIndex === index
        ? {
            ...entry,
            submitted: true,
            attempts: entry.attempts + 1,
            firstCorrect: entry.attempts === 0 ? correct : entry.firstCorrect,
          }
        : entry
    );
    setAnswers(nextAnswers);
    onAttempt(
      index,
      picks[0],
      Date.now() - (startedAt.current ?? Date.now()),
      isMulti || isOrder ? picks : undefined
    );
    if (!completed && nextAnswers.every((entry) => entry.submitted)) onComplete();
  };

  const retry = () => {
    setAnswers((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index
          ? { ...entry, selected: null, selectedSet: [], orderPicks: [], submitted: false }
          : entry
      )
    );
    startedAt.current = Date.now();
    setShuffleSeed((value) => value + 1);
  };

  const goTo = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(nextIndex, items.length - 1));
    setIndex(bounded);
    setHintOpen(false);
    startedAt.current = Date.now();
  };

  const resetRound = () => {
    setAnswers(initialAnswers(items.length));
    setIndex(0);
    setHintOpen(false);
    startedAt.current = Date.now();
  };

  return (
    <section className="mt-10 overflow-hidden rounded-[22px] border border-violet-200 bg-[#faf8ff]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 px-5 py-4 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white">
            <ListChecks size={18} />
          </span>
          <div>
            <h2 className="text-sm font-bold text-zinc-900">知识检查点</h2>
            <p className="text-[11px] text-zinc-400">
              {canSaveProgress
                ? `共 ${items.length} 题 · 首答会计入复习计划`
                : '匿名可作答，登录后保存作答与复习计划'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-semibold text-violet-700">
          {completed && (
            <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-700">
              <CheckCircle2 size={12} />
              已完成
            </span>
          )}
          <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-violet-100">
            {index + 1} / {items.length}
          </span>
        </div>
      </div>

      <fieldset className="p-5 sm:p-7">
        {objective && (
          <p className="mb-3 text-[11px] font-medium text-violet-600">对应目标：{objective}</p>
        )}
        <legend className="w-full text-base font-semibold leading-7 text-zinc-900">
          {item.question}
        </legend>
        {isMulti ? (
          <p className="mt-1.5 text-[11px] font-medium text-violet-600">
            多选题：选出所有正确项，选全才算对
          </p>
        ) : null}
        {isOrder ? (
          <p className="mt-1.5 text-[11px] font-medium text-violet-600">
            排序题：按正确顺序依次点击选项，点错可再点一次取消
          </p>
        ) : null}
        <div className="mt-5 space-y-2.5">
          {displayOrder.map((optionIndex, position) => {
            const option = item.options[optionIndex];
            const correct = isOrder ? false : expectedSet.includes(optionIndex);
            const chosen = isOrder
              ? answer.orderPicks.includes(optionIndex)
              : isMulti
                ? answer.selectedSet.includes(optionIndex)
                : answer.selected === optionIndex;
            const orderPosition = isOrder ? answer.orderPicks.indexOf(optionIndex) + 1 : 0;
            const wrong = answer.submitted && chosen && (isOrder ? !isCorrect : !correct);
            return (
              <button
                key={`${optionIndex}-${option}`}
                type="button"
                role={isOrder ? 'button' : isMulti ? 'checkbox' : 'radio'}
                aria-checked={chosen}
                disabled={answer.submitted}
                onClick={() => selectOption(optionIndex)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  answer.submitted && correct
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : wrong
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : chosen
                        ? 'border-violet-400 bg-violet-50 text-violet-900'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-200'
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center border text-[11px] font-bold ${isMulti ? 'rounded-md' : 'rounded-full'} ${
                    answer.submitted && correct
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : wrong
                        ? 'border-red-400 bg-red-400 text-white'
                        : chosen
                          ? 'border-violet-600 bg-violet-600 text-white'
                          : 'border-zinc-300 text-zinc-400'
                  }`}
                >
                  {answer.submitted && correct ? (
                    <Check size={13} />
                  ) : wrong ? (
                    <X size={13} />
                  ) : orderPosition ? (
                    orderPosition
                  ) : (
                    String.fromCharCode(65 + position)
                  )}
                </span>
                {option}
              </button>
            );
          })}
        </div>

        {answer.submitted ? (
          <div
            className={`mt-5 rounded-xl p-4 ${isCorrect ? 'bg-emerald-100/70' : 'bg-amber-100/70'}`}
          >
            <p className={`text-sm font-bold ${isCorrect ? 'text-emerald-900' : 'text-amber-900'}`}>
              {isCorrect ? '回答正确，理解得很到位' : '还差一点，再看看解析'}
            </p>
            <p className="mt-1.5 text-sm leading-6 text-zinc-600">{item.explanation}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {!isCorrect && (
                <button
                  type="button"
                  onClick={retry}
                  className="flex items-center gap-1.5 text-xs font-semibold text-violet-700"
                >
                  <RotateCcw size={13} />
                  再试一次
                </button>
              )}
              {index < items.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goTo(index + 1)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-violet-700"
                >
                  下一题
                  <ChevronRight size={13} />
                </button>
              ) : (
                <span className="text-xs text-zinc-500">
                  {allSubmitted ? '本节题目已全部作答' : '最后一题'}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex flex-wrap items-start gap-3">
              <button
                type="button"
                onClick={submit}
                disabled={answer.selected === null}
                className="h-11 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
              >
                提交答案
              </button>
              {item.hint ? (
                <button
                  type="button"
                  onClick={() => setHintOpen((value) => !value)}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-4 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                  aria-expanded={hintOpen}
                >
                  <Lightbulb size={14} />
                  {hintOpen ? '收起提示' : '给个提示'}
                </button>
              ) : null}
            </div>
            {hintOpen && item.hint ? (
              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-6 text-amber-900">
                {item.hint}
              </p>
            ) : null}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-violet-100 pt-4">
          <div className="flex items-center gap-1">
            {items.map((entry, entryIndex) => (
              <button
                key={`${entry.question}-${entryIndex}`}
                type="button"
                onClick={() => goTo(entryIndex)}
                aria-label={`第 ${entryIndex + 1} 题`}
                aria-current={entryIndex === index ? 'step' : undefined}
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${
                  entryIndex === index
                    ? 'bg-violet-600 text-white'
                    : answers[entryIndex].submitted
                      ? answers[entryIndex].firstCorrect
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                      : 'bg-white text-zinc-400 ring-1 ring-zinc-200'
                }`}
              >
                {entryIndex + 1}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white disabled:opacity-30"
              aria-label="上一题"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={index === items.length - 1}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white disabled:opacity-30"
              aria-label="下一题"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {allSubmitted && (
          <div className="mt-5 rounded-xl bg-white p-4 ring-1 ring-violet-100">
            <p className="text-sm font-semibold text-zinc-900">
              本节完成：首答答对 {firstCorrectCount} / {items.length} 题
            </p>
            <p className="mt-1 text-xs leading-6 text-zinc-500">
              {firstCorrectCount === items.length
                ? '全部答对。错题会在之后的复习中再次出现，别忘了回来巩固。'
                : '错题已进入复习计划，之后会按间隔再次出现；也可以现在再练一轮。'}
            </p>
            <button
              type="button"
              onClick={resetRound}
              className="mt-3 text-xs font-semibold text-violet-700"
            >
              再练一轮
            </button>
          </div>
        )}
      </fieldset>
    </section>
  );
}
