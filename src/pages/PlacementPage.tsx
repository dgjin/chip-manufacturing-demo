import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Compass, RotateCcw, X } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { learningApi } from '@/lib/learningApi';

interface PlacementQuestion {
  lessonId: string;
  lessonTitle: string;
  objective: string | undefined;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export function PlacementPage() {
  const { courseId } = useParams();
  const { courses } = useLearning();
  const { user } = useAuth();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);
  const course = courses.find((item) => item.id === courseId);

  if (!course) return <Navigate to="/library" replace />;

  const questions: PlacementQuestion[] = course.lessons
    .map((lesson) => {
      const item = lesson.quizItems?.[0] ?? lesson.quiz;
      if (!item || !Array.isArray(item.options) || item.options.length < 2) return null;
      return {
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        objective: lesson.objectives?.[0],
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        explanation: item.explanation,
      };
    })
    .filter((item): item is PlacementQuestion => Boolean(item));

  const answered = questions.filter((item) => answers[item.lessonId] !== undefined).length;
  const results = questions.map((item) => ({
    ...item,
    selected: answers[item.lessonId],
    correct: answers[item.lessonId] === item.correctIndex,
  }));
  const score = results.filter((item) => item.correct).length;
  const firstWrong = results.find((item) => !item.correct);
  const recommended = firstWrong ?? results[results.length - 1];
  const recommendedLesson = course.lessons.find((lesson) => lesson.id === recommended?.lessonId);

  const submit = () => {
    if (answered < questions.length) return;
    setSubmitted(true);
    if (user && !saved) {
      setSaved(true);
      void learningApi
        .logEvent('placement_completed', {
          courseId: course.id,
          score,
          total: questions.length,
          recommendedLessonId: recommended?.lessonId,
        })
        .catch(() => undefined);
    }
  };

  const reset = () => {
    setAnswers({});
    setSubmitted(false);
    setSaved(false);
  };

  if (!questions.length) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="text-3xl font-bold">这⻔课还没有可用的放置测</h1>
        <p className="mt-3 text-sm text-zinc-500">先按顺序学习，或回到课程页查看内容。</p>
        <Link
          to={`/learn/${course.id}/${course.lessons[0].id}`}
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white"
        >
          进入课程
          <ArrowRight size={16} />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-5 pb-20 pt-8 sm:px-8">
      <Link
        to={`/learn/${course.id}/${course.lessons[0].id}`}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 hover:text-violet-700"
      >
        <ArrowLeft size={13} />
        返回课程
      </Link>
      <header className="mt-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Placement check
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.035em] sm:text-4xl">
          先测一下，再决定从哪节开始
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-500">
          每节抽一道题，覆盖先修判断。结果只给建议，不会自动把章节标记为已掌握；你可以随时回到第一节。
        </p>
      </header>

      {!submitted ? (
        <>
          <div className="sticky top-3 z-10 mt-6 flex items-center justify-between rounded-xl border border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur">
            <span className="text-xs text-zinc-500">
              已作答 {answered} / {questions.length}
            </span>
            <button
              type="button"
              onClick={submit}
              disabled={answered < questions.length}
              className="flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
            >
              查看建议
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {questions.map((item, index) => (
              <section
                key={item.lessonId}
                className="rounded-2xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                      第 {index + 1} 题 · {item.lessonTitle}
                    </p>
                    <h2 className="mt-2 text-base font-bold leading-7 text-zinc-900">
                      {item.question}
                    </h2>
                    {item.objective ? (
                      <p className="mt-1 text-[11px] leading-5 text-zinc-400">
                        对应目标：{item.objective}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {item.options.map((option, optionIndex) => {
                    const selected = answers[item.lessonId] === optionIndex;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [item.lessonId]: optionIndex }))
                        }
                        className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          selected
                            ? 'border-violet-400 bg-violet-50 text-violet-900'
                            : 'border-zinc-200 text-zinc-600 hover:border-violet-200'
                        }`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[9px] font-bold">
                          {String.fromCharCode(65 + optionIndex)}
                        </span>
                        {option}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      ) : (
        <section className="mt-6 rounded-[24px] border border-violet-200 bg-[#faf8ff] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700">
                <Compass size={14} />
                建议起点
              </p>
              <h2 className="mt-2 text-2xl font-bold text-zinc-950">
                从「{recommendedLesson?.title}」开始
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                答对 {score} / {questions.length} 题。
                {firstWrong
                  ? '第一个没答对的章节更适合作为起点，先补上它的前置概念。'
                  : '全部答对，可以直接从最后一节复习或挑战。'}
              </p>
            </div>
            <div className="rounded-2xl bg-white px-5 py-4 text-center ring-1 ring-violet-100">
              <p className="text-3xl font-bold text-violet-700">
                {Math.round((score / questions.length) * 100)}%
              </p>
              <p className="mt-1 text-[10px] text-zinc-400">放置测得分</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {recommendedLesson ? (
              <Link
                to={`/learn/${course.id}/${recommendedLesson.id}`}
                className="flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700"
              >
                从这里开始
                <ArrowRight size={15} />
              </Link>
            ) : null}
            <button
              type="button"
              onClick={reset}
              className="flex h-11 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-600"
            >
              <RotateCcw size={14} />
              重做
            </button>
          </div>

          <div className="mt-6 space-y-2">
            {results.map((item) => (
              <div
                key={item.lessonId}
                className="flex items-start gap-2 rounded-xl bg-white px-3 py-2.5 text-xs ring-1 ring-zinc-100"
              >
                {item.correct ? (
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
                ) : (
                  <X size={15} className="mt-0.5 shrink-0 text-amber-600" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-zinc-700">{item.lessonTitle}</p>
                  {!item.correct ? (
                    <p className="mt-1 leading-5 text-zinc-500">{item.explanation}</p>
                  ) : null}
                </div>
                <Link
                  to={`/learn/${course.id}/${item.lessonId}`}
                  className="shrink-0 text-[10px] font-semibold text-violet-600 hover:text-violet-800"
                >
                  查看
                </Link>
              </div>
            ))}
          </div>
          {user ? (
            <p className="mt-4 flex items-center gap-1.5 text-[10px] text-zinc-400">
              <Check size={12} />
              放置测结果只作为建议，不写入掌握度。
            </p>
          ) : (
            <p className="mt-4 text-[10px] text-zinc-400">
              登录后可保存放置测事件，但结果仍只作为建议。
            </p>
          )}
        </section>
      )}
    </div>
  );
}
