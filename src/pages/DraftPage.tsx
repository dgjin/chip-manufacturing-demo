import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  Layers3,
  LoaderCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { withOriginalCourseMedia } from '@/data/lessonMedia';
import {
  resolveDemoSkill,
  resolveDemoStyle,
  visualSkillMeta,
  visualStyleMeta,
} from '@/lib/visualSkills';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { clearDraft, loadDraft, saveDraft } from '@/lib/courseDraft';
import { aiApi } from '@/lib/learningApi';
import type { GenerationJob, Lesson } from '@/types/learning';

const REFINEMENT_KEY = 'zhixu-refinement-job-v1';

interface PendingRefinement {
  jobId: string;
  instruction: string;
  lessonIds: string[];
}

function refinementKey(userId: string) {
  return `${REFINEMENT_KEY}:${userId}`;
}

function readPendingRefinement(userId: string | null | undefined): PendingRefinement | null {
  if (!userId) return null;
  try {
    const raw = window.sessionStorage.getItem(refinementKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingRefinement>;
    if (
      typeof parsed.jobId !== 'string' ||
      typeof parsed.instruction !== 'string' ||
      !Array.isArray(parsed.lessonIds)
    ) {
      return null;
    }
    return { jobId: parsed.jobId, instruction: parsed.instruction, lessonIds: parsed.lessonIds };
  } catch {
    return null;
  }
}

function savePendingRefinement(userId: string, value: PendingRefinement) {
  try {
    window.sessionStorage.setItem(refinementKey(userId), JSON.stringify(value));
  } catch {
    // ignore
  }
}

function clearPendingRefinement(userId: string) {
  try {
    window.sessionStorage.removeItem(refinementKey(userId));
  } catch {
    // ignore
  }
}

const suggestions = [
  '补充更多产线案例',
  '把参数和判断标准讲得更具体',
  '减少重复，压缩篇幅',
  '增加排故和计算题',
];

function lessonLabel(lesson: Lesson, index: number) {
  return `第 ${index + 1} 节 · ${lesson.title}`;
}

export function DraftPage() {
  const { user } = useAuth();
  const { addCourse, notify } = useLearning();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => loadDraft(user?.id));
  const [initialRefinement] = useState(() => readPendingRefinement(user?.id));
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialRefinement) return initialRefinement.lessonIds;
    return draft?.course.lessons.map((lesson) => lesson.id) ?? [];
  });
  const [instruction, setInstruction] = useState(initialRefinement?.instruction ?? '');
  const [error, setError] = useState('');
  const [jobId, setJobId] = useState<string | null>(initialRefinement?.jobId ?? null);
  const [progress, setProgress] = useState<GenerationJob | null>(null);
  const [refining, setRefining] = useState(Boolean(initialRefinement));
  const [sourceConfirmed, setSourceConfirmed] = useState(false);
  const [visualConfirmed, setVisualConfirmed] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const pendingRound = useRef<{ instruction: string; lessonIds: string[] } | null>(
    initialRefinement
      ? { instruction: initialRefinement.instruction, lessonIds: initialRefinement.lessonIds }
      : null
  );

  useEffect(() => {
    if (!jobId || !user) return;
    let cancelled = false;
    let finished = false;
    const poll = async () => {
      try {
        const job = await aiApi.getGenerationJob(jobId);
        if (cancelled || finished) return;
        setProgress(job);
        if (job.status === 'completed' && job.course) {
          finished = true;
          const round = pendingRound.current;
          const nextCourse = withOriginalCourseMedia(job.course);
          setDraft((current) => {
            if (!current) return current;
            const next = {
              ...current,
              course: nextCourse,
              rounds: round
                ? [...current.rounds, { ...round, createdAt: new Date().toISOString() }]
                : current.rounds,
              updatedAt: new Date().toISOString(),
            };
            if (user) saveDraft(user.id, next);
            return next;
          });
          pendingRound.current = null;
          if (user) clearPendingRefinement(user.id);
          setJobId(null);
          setProgress(null);
          setRefining(false);
          setSourceConfirmed(false);
          setVisualConfirmed(false);
          setInstruction('');
          notify('本轮完善已应用；请重新核对来源与引用，再确认最终稿');
        } else if (job.status === 'failed') {
          finished = true;
          pendingRound.current = null;
          if (user) clearPendingRefinement(user.id);
          setJobId(null);
          setProgress(null);
          setRefining(false);
          setError(job.error || '本轮完善失败，请重试');
        } else if (job.status === 'cancelled') {
          finished = true;
          pendingRound.current = null;
          if (user) clearPendingRefinement(user.id);
          setJobId(null);
          setProgress(null);
          setRefining(false);
          notify('已取消本轮完善');
        }
      } catch (reason) {
        if (cancelled || finished) return;
        finished = true;
        pendingRound.current = null;
        if (user) clearPendingRefinement(user.id);
        setJobId(null);
        setProgress(null);
        setRefining(false);
        setError(reason instanceof Error ? reason.message : '完善进度读取失败');
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [jobId, user, notify]);

  if (!user) {
    return (
      <div className="mx-auto max-w-[820px] px-5 pb-16 pt-10 sm:px-8">
        <h1 className="text-3xl font-bold tracking-[-0.03em]">课程草稿</h1>
        <p className="mt-3 text-sm text-zinc-500">登录后才能确认和保存课程草稿。</p>
        <Link
          to="/auth?from=%2Fdraft"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white"
        >
          登录 / 注册
          <ArrowRight size={15} />
        </Link>
      </div>
    );
  }

  if (!draft) {
    return <Navigate to="/" replace />;
  }

  const activeLesson =
    draft.course.lessons.find((lesson) => lesson.id === activeLessonId) ?? draft.course.lessons[0];
  const provenance = draft.course.provenance;
  const grounded = Boolean(provenance?.sourceName) || provenance?.grounded === true;
  const citationCount = draft.course.lessons.reduce(
    (sum, lesson) => sum + (lesson.citations?.length ?? 0),
    0
  );
  const claimCount = draft.course.lessons.reduce(
    (sum, lesson) => sum + (lesson.citations?.filter((citation) => citation.claim).length ?? 0),
    0
  );
  const autoCitationCount = draft.course.lessons.reduce(
    (sum, lesson) => sum + (lesson.citations?.filter((citation) => citation.auto).length ?? 0),
    0
  );
  const citationCoverage = draft.course.lessons.map((lesson) => {
    const teaching = lesson.sections
      .map((section, index) => ({ section, index }))
      .filter(({ section }) => !/案例|练习/.test(section.heading));
    const covered = new Set(
      (lesson.citations || [])
        .map((citation) => citation.sectionIndex)
        .filter((index): index is number => Number.isInteger(index))
    );
    return {
      lesson,
      total: teaching.length,
      covered: teaching.filter(({ index }) => covered.has(index)).length,
    };
  });
  const lowCoverage = citationCoverage.filter(
    (item) => item.total > 0 && item.covered < item.total
  );
  const lessonsWithoutCitations = grounded
    ? draft.course.lessons.filter((lesson) => !lesson.citations?.length)
    : [];
  const visualDemos = draft.course.lessons.flatMap((lesson) => lesson.demos ?? []);
  const hasVisuals = visualDemos.length > 0;
  const cannotConfirm =
    !sourceConfirmed || (hasVisuals && !visualConfirmed) || lessonsWithoutCitations.length > 0;
  const allSelected = selectedIds.length === draft.course.lessons.length;
  const percent = progress?.total
    ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
    : 8;

  const toggleLesson = (lessonId: string) => {
    setSelectedIds((current) =>
      current.includes(lessonId) ? current.filter((id) => id !== lessonId) : [...current, lessonId]
    );
  };

  const refine = async () => {
    if (!instruction.trim()) {
      setError('写下你想补充或调整的内容');
      return;
    }
    if (!selectedIds.length) {
      setError('至少选择一节要完善的章节');
      return;
    }
    setError('');
    setRefining(true);
    pendingRound.current = { instruction: instruction.trim(), lessonIds: selectedIds };
    try {
      const id = await aiApi.startRefinement(draft.course, instruction.trim(), selectedIds);
      if (user) {
        savePendingRefinement(user.id, {
          jobId: id,
          instruction: instruction.trim(),
          lessonIds: selectedIds,
        });
      }
      setJobId(id);
    } catch (reason) {
      setRefining(false);
      pendingRound.current = null;
      setError(reason instanceof Error ? reason.message : '本轮完善没有开始，请重试');
    }
  };

  const cancelRefinement = () => {
    if (jobId) void aiApi.cancelGeneration(jobId).catch(() => undefined);
    if (user) clearPendingRefinement(user.id);
    pendingRound.current = null;
    setJobId(null);
    setProgress(null);
    setRefining(false);
    notify('已取消本轮完善');
  };

  const confirmFinal = () => {
    if (!sourceConfirmed) {
      setError(
        grounded ? '请先核对来源、引用和关键参数，并勾选确认' : '请先确认你知悉这份内容没有外部来源'
      );
      return;
    }
    if (hasVisuals && !visualConfirmed) {
      setError('请先查看全部视觉分镜，并确认图和动画与讲解一致');
      return;
    }
    if (lessonsWithoutCitations.length > 0) {
      setError('还有章节没有原文引用，不能确认最终稿');
      return;
    }
    const finalCourse = provenance
      ? { ...draft.course, provenance: { ...provenance, confirmedByAuthor: true } }
      : draft.course;
    addCourse(finalCourse);
    if (user) clearDraft(user.id);
    notify('课程已保存到内容库');
    navigate(`/learn/${finalCourse.id}/${finalCourse.lessons[0].id}`);
  };

  const discard = () => {
    if (user) clearDraft(user.id);
    notify('草稿已放弃');
    navigate('/');
  };

  return (
    <div className="mx-auto max-w-[1380px] px-5 pb-20 pt-8 sm:px-8 lg:px-10 xl:px-12">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/"
            className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400 hover:text-violet-700"
          >
            <ArrowLeft size={13} />
            回到首页
          </Link>
          <p className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
            课程草稿
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-semibold tracking-normal text-amber-800">
              未保存
            </span>
          </p>
          <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-[-0.04em] text-zinc-950 sm:text-4xl">
            {draft.course.title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-500">{draft.course.description}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-zinc-200">
              {draft.course.category}
            </span>
            <span>{draft.course.difficulty}</span>
            <span>·</span>
            <span>{draft.course.lessons.length} 节</span>
            <span>·</span>
            <span>
              {draft.course.lessons.reduce((sum, lesson) => sum + lesson.duration, 0)} 分钟
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={confirmFinal}
            disabled={refining || cannotConfirm}
            className="flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(124,58,237,0.2)] hover:bg-violet-700 disabled:opacity-60"
          >
            <CheckCircle2 size={16} />
            确认最终稿并保存
          </button>
          <p className="text-[10px] text-zinc-400">
            {cannotConfirm ? '先完成下方来源与视觉核对' : '确认后才会出现在内容库'}
          </p>
        </div>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="space-y-5">
          <section className="rounded-[22px] border border-zinc-200 bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                <Layers3 size={15} className="text-violet-600" />
                课程结构
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(allSelected ? [] : draft.course.lessons.map((lesson) => lesson.id))
                }
                className="text-[10px] font-semibold text-zinc-400 hover:text-violet-700"
              >
                {allSelected ? '全部取消' : '全选'}
              </button>
            </div>
            <div className="space-y-2">
              {draft.course.lessons.map((lesson, index) => {
                const active = lesson.id === activeLesson.id;
                const selected = selectedIds.includes(lesson.id);
                return (
                  <div
                    key={lesson.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      active ? 'border-violet-300 bg-violet-50/60' : 'border-zinc-100 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleLesson(lesson.id)}
                        aria-label={`选择${lesson.title}`}
                        className="mt-1 h-4 w-4 shrink-0 accent-violet-600"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveLessonId(lesson.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="line-clamp-2 text-xs font-semibold leading-5 text-zinc-800">
                          {lessonLabel(lesson, index)}
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-[10px] text-zinc-400">
                          <Clock3 size={10} />
                          {lesson.duration} 分钟 · {lesson.type}
                          {lesson.quizItems?.length ? ` · ${lesson.quizItems.length} 题` : ''}
                        </p>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-[22px] border border-zinc-200 bg-white p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
              <RotateCcw size={15} className="text-violet-600" />
              完善记录
            </h2>
            {draft.rounds.length === 0 ? (
              <p className="mt-3 text-[11px] leading-5 text-zinc-400">
                还没有补充记录。写一条要求并选择章节，就可以开始第一轮完善。
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {draft.rounds.map((round, index) => (
                  <li
                    key={`${round.createdAt}-${index}`}
                    className="border-l-2 border-violet-100 pl-3"
                  >
                    <p className="text-[10px] font-semibold text-violet-600">第 {index + 1} 轮</p>
                    <p className="mt-1 text-[11px] leading-5 text-zinc-600">{round.instruction}</p>
                    <p className="mt-1 text-[9px] text-zinc-400">
                      改了 {round.lessonIds.length} 节 ·{' '}
                      {new Date(round.createdAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-5">
          <section className="rounded-[22px] border border-violet-200 bg-[#faf8ff] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                  <Sparkles size={15} className="text-violet-600" />
                  继续完善
                </h2>
                <p className="mt-1 text-[11px] leading-5 text-zinc-500">
                  已选 {selectedIds.length} / {draft.course.lessons.length}{' '}
                  节。要求会应用到选中的章节，其他章节保持不变。
                </p>
              </div>
              <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-zinc-500 ring-1 ring-violet-100">
                第 {draft.rounds.length + 1} 轮
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setInstruction(suggestion)}
                  disabled={refining}
                  className="rounded-full border border-violet-100 bg-white px-3 py-1.5 text-[10px] font-medium text-zinc-600 hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <textarea
              value={instruction}
              onChange={(event) => {
                setInstruction(event.target.value);
                if (error) setError('');
              }}
              rows={3}
              maxLength={1000}
              disabled={refining}
              placeholder="例如：给染色和拉伸各补一个产线异常案例，把测验改成排障题，保留现有参数范围。"
              className="mt-3 w-full resize-none rounded-xl border border-violet-100 bg-white px-3.5 py-3 text-sm leading-6 outline-none placeholder:text-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:opacity-60"
            />
            {error ? <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p> : null}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[10px] text-zinc-400">{instruction.length} / 1000</p>
              {refining ? (
                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-zinc-500">
                    {progress?.total
                      ? `正在完善第 ${Math.min(progress.completed + 1, progress.total)} / ${progress.total} 节`
                      : '正在准备本轮完善…'}
                  </span>
                  <button
                    type="button"
                    onClick={cancelRefinement}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[11px] font-semibold text-zinc-600"
                  >
                    <LoaderCircle size={12} className="animate-spin" />
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void refine()}
                  className="flex h-10 items-center gap-2 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-violet-700"
                >
                  应用本轮完善
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
            {refining ? (
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-violet-500 transition-[width] duration-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
            ) : null}
          </section>

          <article className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                  Lesson preview
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-tight text-zinc-950">
                  {activeLesson.title}
                </h2>
              </div>
              <span className="flex items-center gap-1 text-[10px] text-zinc-400">
                <FileText size={12} />
                {activeLesson.duration} 分钟 · {activeLesson.sections.length} 段
              </span>
            </div>
            <p className="mt-4 text-sm leading-7 text-zinc-500">{activeLesson.intro}</p>
            {activeLesson.objectives?.length ? (
              <div className="mt-4 rounded-xl bg-violet-50/70 p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700">
                  本节目标
                </p>
                <ul className="mt-2 space-y-1 pl-4 text-xs leading-6 text-zinc-600">
                  {activeLesson.objectives.map((objective) => (
                    <li key={objective} className="list-disc">
                      {objective}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-5 space-y-6">
              {activeLesson.sections.map((section) => (
                <section key={section.heading}>
                  <h3 className="text-sm font-bold text-zinc-900">{section.heading}</h3>
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-6 text-zinc-600">
                    {section.content}
                  </p>
                </section>
              ))}
            </div>
            <div className="mt-5 border-t border-zinc-100 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                案例
              </p>
              <p className="mt-1.5 whitespace-pre-line text-xs leading-6 text-zinc-600">
                {activeLesson.example}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-zinc-400">
              <span className="rounded-full bg-zinc-50 px-2 py-1">
                {activeLesson.quizItems?.length ?? 1} 道测验
              </span>
              <span className="rounded-full bg-zinc-50 px-2 py-1">
                {activeLesson.demos?.length ?? 0} 段演示
              </span>
              {activeLesson.citations?.length ? (
                <span className="rounded-full bg-zinc-50 px-2 py-1">
                  {activeLesson.citations.length} 处原文引用
                </span>
              ) : null}
            </div>
          </article>

          <section className="rounded-[22px] border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">视觉分镜</h2>
                <p className="mt-1 text-[10px] leading-5 text-zinc-400">
                  确认每张图、每段动画都和讲解一致；风格可到学习页临时切换预览。
                </p>
              </div>
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-700">
                {visualDemos.length} 个演示
              </span>
            </div>
            {hasVisuals ? (
              <div className="mt-3 space-y-3">
                {draft.course.lessons.map((lesson) =>
                  lesson.demos?.length ? (
                    <div key={lesson.id}>
                      <p className="text-[11px] font-semibold text-zinc-700">{lesson.title}</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {lesson.demos.map((demo) => {
                          const skill = resolveDemoSkill(demo);
                          const style = resolveDemoStyle(demo);
                          return (
                            <li
                              key={`${lesson.id}-${demo.kind}-${demo.title}`}
                              className="rounded-lg bg-zinc-50 px-2.5 py-2"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-semibold">
                                <span className="rounded bg-white px-1.5 py-0.5 text-zinc-500 ring-1 ring-zinc-200">
                                  {visualSkillMeta[skill].label}
                                </span>
                                <span className="rounded bg-white px-1.5 py-0.5 text-violet-600 ring-1 ring-zinc-200">
                                  {visualStyleMeta[style].label}
                                </span>
                                <span className="text-[10px] text-zinc-600">{demo.title}</span>
                              </div>
                              <p className="mt-1 text-[10px] leading-5 text-zinc-500">
                                {demo.visualBrief?.concept || demo.caption}
                              </p>
                              {demo.visualBrief?.mustShow?.length ? (
                                <p className="mt-0.5 text-[9px] leading-4 text-zinc-400">
                                  必须出现：{demo.visualBrief.mustShow.join('、')}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null
                )}
              </div>
            ) : (
              <p className="mt-3 text-[11px] leading-5 text-zinc-400">
                这份草稿没有演示，可直接跳到来源核对。
              </p>
            )}
            <label className="mt-3 flex items-start gap-2 rounded-xl bg-zinc-50 p-3 text-[11px] leading-5 text-zinc-600">
              <input
                type="checkbox"
                checked={visualConfirmed}
                onChange={(event) => {
                  setVisualConfirmed(event.target.checked);
                  if (error) setError('');
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600"
              />
              我已查看全部视觉分镜，图和动画与本节讲解一致；没有把资料外参数画进去。
            </label>
          </section>

          <section className="rounded-[22px] border border-zinc-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900">来源与核验</h2>
                <p className="mt-1 text-[10px] leading-5 text-zinc-400">
                  确认最终稿前，请核对来源、引用和关键参数。
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${grounded ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}
              >
                {grounded ? '有来源' : '无外部来源'}
              </span>
            </div>
            {grounded ? (
              <div className="mt-3 space-y-1 text-[11px] leading-5 text-zinc-600">
                <p>
                  来源：《{provenance?.sourceName}》
                  {provenance?.sourceType ? `（${provenance.sourceType}` : ''}
                  {provenance?.sourcePublisher ? `，${provenance.sourcePublisher}` : ''}
                  {provenance?.sourceType ? '）' : ''}
                  {provenance?.sourcePublishedAt ? ` · ${provenance.sourcePublishedAt}` : ''}
                </p>
                <p>
                  全课 {citationCount} 处原文引用、{claimCount} 条结论对应
                  {lessonsWithoutCitations.length
                    ? `；${lessonsWithoutCitations.length} 节缺引用`
                    : '；每节都有引用'}
                </p>
                <p className={lowCoverage.length ? 'text-amber-700' : ''}>
                  讲解段引用覆盖：
                  {lowCoverage.length ? `${lowCoverage.length} 节未覆盖全部讲解段` : '全部覆盖'}
                </p>
                {autoCitationCount > 0 ? (
                  <p className="text-amber-700">
                    其中 {autoCitationCount} 条为自动匹配，请重点核对是否真的支撑本段。
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 text-[11px] leading-5 text-amber-800">
                这份草稿没有外部资料，只能作为通识内容使用，不应作为工艺参数、标准或生产依据。
              </p>
            )}
            <label className="mt-3 flex items-start gap-2 rounded-xl bg-zinc-50 p-3 text-[11px] leading-5 text-zinc-600">
              <input
                type="checkbox"
                checked={sourceConfirmed}
                onChange={(event) => {
                  setSourceConfirmed(event.target.checked);
                  if (error) setError('');
                }}
                disabled={lessonsWithoutCitations.length > 0}
                className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600"
              />
              {grounded
                ? '我已核对来源、逐节引用和关键参数，确认它们与原文一致；我知道这不等于第三方认证。'
                : '我知悉这份内容没有外部来源，不会把其中的具体说法当作标准或参数依据。'}
            </label>
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-zinc-200 bg-white p-5">
            <div>
              <p className="text-xs font-semibold text-zinc-700">确认后保存到内容库</p>
              <p className="mt-1 text-[10px] text-zinc-400">
                草稿目前只在你的浏览器里；点确认后才会写入账号。
              </p>
            </div>
            <div className="flex items-center gap-2">
              {discardConfirm ? (
                <>
                  <span className="text-[11px] text-zinc-500">确定放弃这份草稿？</span>
                  <button
                    type="button"
                    onClick={discard}
                    className="h-9 rounded-lg bg-red-600 px-3 text-[11px] font-semibold text-white"
                  >
                    确定放弃
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscardConfirm(false)}
                    className="h-9 rounded-lg border border-zinc-200 px-3 text-[11px] font-semibold text-zinc-600"
                  >
                    取消
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setDiscardConfirm(true)}
                  disabled={refining}
                  className="h-9 rounded-lg border border-zinc-200 px-3 text-[11px] font-semibold text-zinc-500 hover:text-red-600 disabled:opacity-50"
                >
                  放弃草稿
                </button>
              )}
              <button
                type="button"
                onClick={confirmFinal}
                disabled={refining || cannotConfirm}
                className="flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
              >
                <Check size={14} />
                确认最终稿
              </button>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
