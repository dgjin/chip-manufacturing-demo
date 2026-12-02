import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock3,
  Compass,
  Globe2,
  Heart,
  History,
  Lightbulb,
  Link2,
  LockKeyhole,
  NotebookPen,
  RotateCcw,
  Share2,
  Sparkles,
  Target,
} from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LessonDemoGallery } from '@/components/learning/LessonDemoGallery';
import { LessonNarrator } from '@/components/learning/LessonNarrator';
import { LessonQuizPanel } from '@/components/learning/LessonQuizPanel';
import { LessonSimulation } from '@/components/learning/LessonSimulation';
import { lessonSimulations } from '@/lib/lessonSimulations';
import { LessonHistoryModal } from '@/components/learning/LessonHistoryModal';
import { LessonRegenerateModal } from '@/components/learning/LessonRegenerateModal';
import { LessonMediaGallery } from '@/components/learning/LessonMediaGallery';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { extractParameterClaims } from '@/lib/contentTrust';
import { buildLessonBlocks } from '@/lib/lessonBlocks';
import { LessonSection } from '@/components/learning/LessonSection';
import { getCourseProgress } from '@/lib/learning';
import { learningApi } from '@/lib/learningApi';
import type { Lesson, LessonBlock } from '@/types/learning';

// 引用来源分级：一手标准/教材 > 技术文件 > 网络公开资料
const SOURCE_TIERS: Record<string, { label: string; className: string }> = {
  '标准/规范': { label: '一手标准', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  '教材/专著': { label: '教材', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  '论文/研究报告': { label: '论文', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  '设备/工艺手册': { label: '设备手册', className: 'bg-sky-50 text-sky-700 ring-sky-100' },
  '专利/技术文献': { label: '专利', className: 'bg-sky-50 text-sky-700 ring-sky-100' },
  企业工艺文件: { label: '企业资料', className: 'bg-amber-50 text-amber-700 ring-amber-100' },
  网络公开资料: { label: '网络资料', className: 'bg-zinc-100 text-zinc-600 ring-zinc-200' },
};

function sourceTier(sourceType?: string) {
  if (!sourceType) return null;
  return (
    SOURCE_TIERS[sourceType] || {
      label: '未分级',
      className: 'bg-zinc-100 text-zinc-500 ring-zinc-200',
    }
  );
}

export function LearnPage() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const {
    courses,
    toggleFavorite,
    toggleCourseVisibility,
    toggleLessonComplete,
    replaceLesson,
    setLastLesson,
    saveNote,
    recordAttempt,
    resetProgress,
    notify,
  } = useLearning();
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const course = courses.find((item) => item.id === courseId);
  const lesson = course?.lessons.find((item) => item.id === lessonId);

  useEffect(() => {
    if (courseId && lessonId) {
      setLastLesson(courseId, lessonId);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [courseId, lessonId, setLastLesson]);

  useEffect(() => {
    if (!user || !courseId || !lessonId) return;
    void learningApi.logEvent('lesson_viewed', { courseId, lessonId });
  }, [user, courseId, lessonId]);

  const outlineRef = useRef<HTMLElement | null>(null);

  // 侧栏固定后自己滚动：切到下一节时把当前项滚进可视区，保证完整目录随时可见
  useEffect(() => {
    const container = outlineRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>('[aria-current="page"]');
    if (!active) return;
    const containerRect = container.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const overflowBottom = activeRect.bottom > containerRect.bottom - 16;
    const overflowTop = activeRect.top < containerRect.top + 16;
    if (!overflowBottom && !overflowTop) return;
    const offset = activeRect.top - containerRect.top + container.scrollTop;
    const target = Math.max(0, offset - container.clientHeight / 2 + active.clientHeight / 2);
    container.scrollTo({ top: target, behavior: 'smooth' });
  }, [lesson?.id]);

  if (!course) return <Navigate to="/library" replace />;
  if (!lesson) return <Navigate to={`/learn/${course.id}/${course.lessons[0].id}`} replace />;

  const lessonIndex = course.lessons.findIndex((item) => item.id === lesson.id);
  const parameterClaims = course.source === 'generated' ? extractParameterClaims(lesson) : [];
  const teachingSections = lesson.sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => !/案例|练习/.test(section.heading));
  const citedSections = new Set(
    (lesson.citations || [])
      .map((citation) => citation.sectionIndex)
      .filter((index): index is number => Number.isInteger(index))
  );
  const uncoveredSections = teachingSections.filter(({ index }) => !citedSections.has(index));
  const contentBlocks = lesson.blocks?.length ? lesson.blocks : buildLessonBlocks(lesson);
  const textBlocks = contentBlocks.filter(
    (block): block is Exclude<LessonBlock, { type: 'animation' }> => block.type !== 'animation'
  );
  const nextLesson = course.lessons[lessonIndex + 1];
  const previousLesson = course.lessons[lessonIndex - 1];
  const prerequisiteLesson = lesson.prerequisites?.length
    ? course.lessons.find((item) => item.id === lesson.prerequisites?.[0])
    : previousLesson;
  const prerequisiteCompleted = Boolean(
    prerequisiteLesson && course.completedLessonIds.includes(prerequisiteLesson.id)
  );
  const completed = course.completedLessonIds.includes(lesson.id);
  const progress = getCourseProgress(course);
  const note = course.notes[lesson.id] ?? '';
  const isOwner = Boolean(user && course.ownerId === user.id);
  const handleLessonRegenerated = (updated: Lesson) => {
    replaceLesson(course.id, updated);
    const warnings = updated.qualityWarnings ?? [];
    notify(
      warnings.length
        ? `本节已重写，作答记录已清空；还有 ${warnings.length} 处可以再打磨一次`
        : '本节已重写，旧的作答和复习记录已清空'
    );
    setRegenerateOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const handleLessonRestored = (updated: Lesson) => {
    replaceLesson(course.id, updated);
    notify('本节已恢复，旧的作答和复习记录已清空');
    setHistoryOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const authPath = `/auth?from=${encodeURIComponent(`${location.pathname}${location.search}`)}`;

  const copyShareLink = async () => {
    const shareUrl = `${window.location.origin}/learn/${course.id}/${course.lessons[0].id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('课程链接已复制，匿名用户也可以打开学习');
    } catch {
      const activeElement =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const textArea = document.createElement('textarea');
      textArea.value = shareUrl;
      textArea.setAttribute('readonly', '');
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      let copied: boolean;
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        textArea.remove();
        activeElement?.focus({ preventScroll: true });
      }
      notify(
        copied ? '课程链接已复制，匿名用户也可以打开学习' : '复制失败，请从浏览器地址栏复制课程链接'
      );
    }
  };

  const handleCompleteAndContinue = () => {
    if (!user) {
      if (nextLesson) {
        navigate(`/learn/${course.id}/${nextLesson.id}`);
      } else {
        notify('本次共享课程学习已完成，登录后可保存个人进度');
      }
      return;
    }
    if (!completed) toggleLessonComplete(course.id, lesson.id);
    if (nextLesson) {
      navigate(`/learn/${course.id}/${nextLesson.id}`);
    } else {
      notify(
        progress >= 100 || course.completedLessonIds.length + 1 === course.lessons.length
          ? '恭喜完成这门课程'
          : '本节进度已保存'
      );
    }
  };

  const handleReset = () => {
    resetProgress(course.id);
    navigate(`/learn/${course.id}/${course.lessons[0].id}`);
    notify('课程进度已重置');
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-16 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-zinc-200 bg-white/95 px-3 backdrop-blur sm:px-5 lg:top-0 lg:h-[72px] lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/library"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="返回内容库"
          >
            <ArrowLeft size={19} />
          </Link>
          <div className="hidden h-6 w-px bg-zinc-200 sm:block" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-800">{course.title}</p>
            <p className="hidden text-[10px] text-zinc-400 sm:block">
              {course.category} · {course.difficulty}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="mr-1 hidden text-xs font-medium text-zinc-400 sm:block">
            {user ? (
              <>
                课程进度 <span className="ml-1 font-bold text-violet-700">{progress}%</span>
              </>
            ) : (
              '匿名学习 · 进度不保存'
            )}
          </span>
          {course.visibility === 'shared' && (
            <button
              type="button"
              onClick={() => void copyShareLink()}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-600 transition-colors hover:border-violet-200 hover:text-violet-700 sm:flex"
              aria-label="复制共享课程链接"
              title="复制共享课程链接"
            >
              <Link2 size={16} />
              <span className="hidden xl:inline">复制链接</span>
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-600 transition-colors hover:border-violet-200 hover:text-violet-700 sm:flex"
              aria-label="查看本节历史版本"
              title="查看并恢复历史版本"
            >
              <History size={16} />
              <span className="hidden xl:inline">历史版本</span>
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => setRegenerateOpen(true)}
              className="hidden h-10 items-center gap-1.5 rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-600 transition-colors hover:border-violet-200 hover:text-violet-700 sm:flex"
              aria-label="重写本节内容"
              title="只重写本节，课程结构不变"
            >
              <Sparkles size={16} />
              <span className="hidden xl:inline">重写本节</span>
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => toggleCourseVisibility(course.id)}
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                course.visibility === 'shared'
                  ? 'border-zinc-200 text-zinc-500 hover:bg-zinc-50'
                  : 'border-violet-200 text-violet-700 hover:bg-violet-50'
              }`}
              aria-label={course.visibility === 'shared' ? '将课程设为私有' : '共享课程'}
              title={course.visibility === 'shared' ? '设为私有' : '允许匿名用户查看和学习'}
            >
              {course.visibility === 'shared' ? <LockKeyhole size={16} /> : <Share2 size={16} />}
              <span className="hidden xl:inline">
                {course.visibility === 'shared' ? '设为私有' : '共享课程'}
              </span>
            </button>
          )}
          {user ? (
            <button
              type="button"
              onClick={() => toggleFavorite(course.id)}
              className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${course.favorite ? 'bg-rose-50 text-rose-600' : 'text-zinc-400 hover:bg-zinc-100'}`}
              aria-label={course.favorite ? '取消收藏课程' : '收藏课程'}
              aria-pressed={course.favorite}
            >
              <Heart size={18} fill={course.favorite ? 'currentColor' : 'none'} />
            </button>
          ) : (
            <Link
              to={authPath}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100"
              aria-label="登录后收藏课程"
              title="登录后收藏课程"
            >
              <Heart size={18} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setOutlineOpen((value) => !value)}
            className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 px-3 text-xs font-semibold text-zinc-600 lg:hidden"
            aria-expanded={outlineOpen}
          >
            <BookOpen size={15} />
            目录
            <ChevronDown size={13} />
          </button>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1480px] lg:grid-cols-[286px_minmax(0,1fr)] lg:items-start">
        <aside
          ref={outlineRef}
          className={`${outlineOpen ? 'block' : 'hidden'} border-b border-zinc-200 bg-[#fbfcf9] px-5 py-6 lg:sticky lg:top-[72px] lg:block lg:h-[calc(100vh-72px)] lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r lg:px-5 lg:py-8 [scrollbar-width:thin]`}
        >
          {user ? (
            <div className="flex items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4">
              <div
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full"
                style={{ background: `conic-gradient(#7c3aed ${progress * 3.6}deg, #ececf1 0deg)` }}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xs font-bold text-violet-700">
                  {progress}%
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-zinc-800">课程学习进度</p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {course.completedLessonIds.length} / {course.lessons.length} 节已完成
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
              <Globe2 size={19} className="text-emerald-600" />
              <p className="mt-3 text-xs font-semibold text-zinc-800">正在匿名学习共享课程</p>
              <p className="mt-1.5 text-[11px] leading-5 text-zinc-500">
                阅读与测验无需登录，个人进度和笔记不会保存。
              </p>
              <Link
                to={authPath}
                className="mt-3 inline-flex text-[11px] font-semibold text-violet-700"
              >
                登录并保存进度
              </Link>
            </div>
          )}
          <div className="mt-5 mb-2 flex items-center justify-between px-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              Course outline
            </p>
            <span className="text-[10px] text-zinc-400">{course.lessons.length} 节</span>
          </div>
          <nav className="space-y-1" aria-label="课程章节">
            {course.lessons.map((item, index) => {
              const active = item.id === lesson.id;
              const done = course.completedLessonIds.includes(item.id);
              return (
                <Link
                  key={item.id}
                  to={`/learn/${course.id}/${item.id}`}
                  onClick={() => setOutlineOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${active ? 'border-violet-200 bg-violet-50' : 'border-transparent hover:bg-zinc-100'}`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${done ? 'bg-emerald-100 text-emerald-700' : active ? 'bg-violet-600 text-white' : 'bg-zinc-100 text-zinc-400'}`}
                  >
                    {done ? <Check size={12} /> : index + 1}
                  </span>
                  <span>
                    <span
                      className={`block text-xs font-semibold leading-5 ${active ? 'text-violet-900' : 'text-zinc-600'}`}
                    >
                      {item.title}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-[10px] text-zinc-400">
                      <Clock3 size={10} />
                      {item.duration} 分钟 · {item.type}
                    </span>
                  </span>
                </Link>
              );
            })}
          </nav>
          {course.lessons.length > 1 ? (
            <Link
              to={`/placement/${course.id}`}
              className="mt-4 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-violet-100 bg-violet-50/60 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Compass size={13} />
              我学过一些，先做放置测
            </Link>
          ) : null}
          {user && (
            <button
              type="button"
              onClick={handleReset}
              className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-medium text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            >
              <RotateCcw size={13} />
              重置学习进度
            </button>
          )}
        </aside>

        <main className="min-w-0 px-5 py-9 sm:px-9 lg:px-12 lg:py-12 xl:px-16">
          <article className="mx-auto max-w-[760px]">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-zinc-400">
              <span className="rounded-full bg-violet-100 px-2.5 py-1 text-violet-700">
                {lesson.type}
              </span>
              <span>第 {lessonIndex + 1} 节</span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Clock3 size={12} />约 {lesson.duration} 分钟
              </span>
            </div>
            <h1 className="mt-5 text-[32px] font-bold leading-[1.25] tracking-[-0.035em] text-zinc-950 sm:text-[40px]">
              {lesson.title}
            </h1>
            <p className="mt-5 border-l-2 border-violet-300 pl-4 text-[16px] leading-[1.9] text-zinc-600">
              {lesson.intro}
            </p>
            <LessonNarrator
              key={`${course.id}-${lesson.id}`}
              courseId={course.id}
              lessonId={lesson.id}
              title={lesson.title}
              fallbackText={[
                lesson.title,
                lesson.intro,
                ...lesson.sections.map((section) => `${section.heading}。${section.content}`),
                lesson.example,
              ]
                .filter(Boolean)
                .join('\n')}
            />

            {course.source === 'generated' ? (
              <details className="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3">
                <summary className="cursor-pointer text-[11px] font-semibold text-amber-900">
                  {course.provenance?.sourceName
                    ? '来源与生成说明 · 来源已标注，引用可核对'
                    : 'AI 生成内容说明 · 无外部来源，关键参数待核实'}
                </summary>
                <div className="mt-2 space-y-2 text-[11px] leading-5 text-amber-900/80">
                  <p>
                    {course.provenance
                      ? `由 ${course.provenance.model} 生成于 ${new Date(course.provenance.generatedAt).toLocaleDateString('zh-CN')}`
                      : '由大模型生成，生成记录未保存'}
                    {course.provenance?.sourceName
                      ? `，参考了《${course.provenance.sourceName}》${
                          course.provenance.sourceType
                            ? `（${course.provenance.sourceType}${
                                course.provenance.sourcePublisher
                                  ? `，${course.provenance.sourcePublisher}`
                                  : ''
                              }${
                                course.provenance.sourcePublishedAt
                                  ? `，${course.provenance.sourcePublishedAt}`
                                  : ''
                              }）`
                            : ''
                        }`
                      : ''}
                    {course.provenance?.sourceName
                      ? lesson.citations?.length
                        ? `，本节引用了其中 ${lesson.citations.length} 处原文`
                        : '，但正文没有逐条标注对应段落'
                      : '。这份内容没有引用外部资料'}
                    。
                    {course.provenance?.confirmedByAuthor
                      ? '作者已确认来源与引用；'
                      : '作者尚未逐条确认来源与引用；'}
                    {course.provenance?.sourceName
                      ? '正文引用已逐字核对，但并非每句话都有引用；未标注引用的内容仍需对照原文确认。用于生产前请核对原始资料、设备说明书或工艺文件。'
                      : '其中的具体说法不应作为工艺参数、标准或生产依据。'}
                  </p>
                  {course.provenance?.sourceName && teachingSections.length ? (
                    <p className={uncoveredSections.length ? 'text-amber-800' : 'text-emerald-800'}>
                      讲解段引用覆盖：{teachingSections.length - uncoveredSections.length} /{' '}
                      {teachingSections.length}
                      {uncoveredSections.length
                        ? `；${uncoveredSections.map(({ section }) => `「${section.heading}」`).join('、')}还没有引用`
                        : '，每个讲解段都有原文依据'}
                    </p>
                  ) : null}
                  {parameterClaims.length ? (
                    <div>
                      <p className="font-semibold">本节带具体数值的句子（建议重点核对）：</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {parameterClaims.map((claim) => (
                          <li key={claim}>{claim}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </details>
            ) : null}

            {prerequisiteLesson && !prerequisiteCompleted ? (
              <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-amber-900">建议先学</p>
                  <p className="mt-0.5 truncate text-xs text-amber-800/80">
                    {prerequisiteLesson.title}
                  </p>
                </div>
                <Link
                  to={`/learn/${course.id}/${prerequisiteLesson.id}`}
                  className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-white px-3 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200"
                >
                  先补这一节
                  <ArrowRight size={12} />
                </Link>
              </section>
            ) : null}

            {lesson.objectives?.length ? (
              <section className="mt-6 rounded-2xl border border-violet-100 bg-violet-50/60 p-5">
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700">
                  <Target size={14} />
                  本节目标
                </p>
                <ul className="mt-2.5 space-y-1.5 pl-5 text-sm leading-6 text-zinc-600">
                  {lesson.objectives.map((objective) => (
                    <li key={objective} className="list-disc">
                      {objective}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="mt-11 space-y-11">
              {textBlocks.map((block, index) => (
                <LessonSection key={`${block.type}-${block.heading}`} index={index} block={block} />
              ))}
            </div>

            {lesson.citations?.length ? (
              <details className="mt-6 rounded-2xl border border-zinc-200 bg-white px-4 py-3">
                <summary className="cursor-pointer text-[11px] font-semibold text-zinc-700">
                  参考原文 · {lesson.citations.length} 处
                </summary>
                <div className="mt-3 space-y-3">
                  {lesson.citations.map((citation, index) => (
                    <blockquote
                      key={`${citation.sourceId}-${index}`}
                      className="border-l-2 border-violet-200 pl-3"
                    >
                      {citation.claim ? (
                        <p className="mb-1 text-[11px] font-medium leading-5 text-zinc-700">
                          正文：{citation.claim}
                        </p>
                      ) : null}
                      <p className="text-xs leading-6 text-zinc-600">“{citation.quote}”</p>
                      <footer className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                        {sourceTier(course.provenance?.sourceType) ? (
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-semibold ring-1 ${sourceTier(course.provenance?.sourceType)?.className}`}
                          >
                            {sourceTier(course.provenance?.sourceType)?.label}
                          </span>
                        ) : null}
                        <span>
                          {course.provenance?.sourceName || '参考资料'} · {citation.sourceId}
                        </span>
                        {citation.auto ? (
                          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">
                            自动匹配，请核对
                          </span>
                        ) : null}
                        {citation.note ? <span>· {citation.note}</span> : null}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </details>
            ) : null}

            {lesson.media?.length ? (
              <LessonMediaGallery
                key={`media-${lesson.id}-${lesson.contentVersion ?? 1}`}
                media={lesson.media}
              />
            ) : null}

            {lesson.demos?.length ? (
              <LessonDemoGallery
                key={`demos-${lesson.id}-${lesson.contentVersion ?? 1}`}
                demos={lesson.demos}
              />
            ) : null}

            <section className="relative mt-10 overflow-hidden rounded-[22px] bg-[#f0f7e8] p-6 sm:p-7">
              <Lightbulb
                className="absolute -right-4 -top-4 h-28 w-28 text-lime-900 opacity-[0.05]"
                strokeWidth={1}
              />
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-800">
                Case transfer
              </p>
              <h2 className="mt-2 text-lg font-bold text-zinc-900">换个场景，再用一次</h2>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-[1.9] text-zinc-700">
                {lesson.example}
              </p>
            </section>

            {lesson.keyPoints.length ? (
              <section className="mt-12 rounded-[22px] border border-violet-100 bg-violet-50/40 px-6 py-6">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-violet-900">
                    <Sparkles size={16} className="text-violet-600" />
                    本节要点
                  </h2>
                  <span className="text-[10px] font-medium text-violet-500">
                    {lesson.keyPoints.length} 条
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-violet-700/80">
                  先合上这一页，用自己的话把这几条说一遍，再往下做题——回忆比重读更有用。
                </p>
                <ul className="mt-4 space-y-3">
                  {lesson.keyPoints.map((point, index) => (
                    <li key={point} className="flex gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold text-violet-700 ring-1 ring-violet-200">
                        {index + 1}
                      </span>
                      <p className="text-[14.5px] leading-[1.85] text-zinc-700">{point}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {lesson.simulation || lessonSimulations[lesson.id] ? (
              <LessonSimulation
                model={
                  (lesson.simulation?.model ?? lessonSimulations[lesson.id].model) as
                    | 'implant-profile'
                    | 'adhesive-peel'
                }
                title={lesson.simulation?.title ?? lessonSimulations[lesson.id]?.title}
              />
            ) : null}

            <LessonQuizPanel
              key={`${lesson.id}-${lesson.contentVersion ?? 1}`}
              lesson={lesson}
              completed={completed}
              canSaveProgress={Boolean(user)}
              onComplete={() => toggleLessonComplete(course.id, lesson.id)}
              onAttempt={(itemIndex, selectedIndex, durationMs, selectedIndexes) => {
                void recordAttempt({
                  courseId: course.id,
                  lessonId: lesson.id,
                  itemIndex,
                  selectedIndex,
                  ...(selectedIndexes?.length ? { selectedIndexes } : {}),
                  durationMs,
                  source: 'lesson',
                });
              }}
            />

            {user ? (
              <details className="group mt-8 rounded-2xl border border-zinc-200">
                <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-zinc-700">
                  <span className="flex items-center gap-2">
                    <NotebookPen size={17} className="text-zinc-400" />
                    我的学习笔记
                  </span>
                  <ChevronDown
                    size={15}
                    className="text-zinc-400 transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="border-t border-zinc-100 p-5 pt-4">
                  <label htmlFor="lesson-note" className="sr-only">
                    本节学习笔记
                  </label>
                  <textarea
                    id="lesson-note"
                    value={note}
                    onChange={(event) => saveNote(course.id, lesson.id, event.target.value)}
                    rows={4}
                    placeholder="写下你的理解、疑问或一个可以实践的想法…"
                    className="w-full resize-none rounded-xl bg-zinc-50 p-4 text-sm leading-7 outline-none placeholder:text-zinc-300 focus:ring-2 focus:ring-violet-100"
                  />
                  <p className="mt-2 text-right text-[10px] text-zinc-400">
                    笔记会自动保存到 MySQL
                  </p>
                </div>
              </details>
            ) : (
              <section className="mt-8 flex flex-col gap-4 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <NotebookPen size={19} className="mt-0.5 shrink-0 text-zinc-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-700">登录后记录学习笔记</h2>
                    <p className="mt-1 text-xs leading-5 text-zinc-400">
                      笔记、收藏与学习进度仅保存在你的账号中。
                    </p>
                  </div>
                </div>
                <Link
                  to={authPath}
                  className="flex h-10 shrink-0 items-center justify-center rounded-xl bg-white px-4 text-xs font-semibold text-violet-700 shadow-sm ring-1 ring-zinc-200 hover:bg-violet-50"
                >
                  登录 / 注册
                </Link>
              </section>
            )}

            <footer className="mt-10 flex flex-col-reverse gap-3 border-t border-zinc-200 pt-7 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                disabled={!previousLesson}
                onClick={() =>
                  previousLesson && navigate(`/learn/${course.id}/${previousLesson.id}`)
                }
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={15} />
                上一节
              </button>
              <div className="flex items-center gap-3">
                {user && (
                  <button
                    type="button"
                    onClick={() => toggleLessonComplete(course.id, lesson.id)}
                    className={`hidden h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold sm:flex ${completed ? 'text-emerald-700 hover:bg-emerald-50' : 'text-zinc-500 hover:bg-zinc-100'}`}
                  >
                    <CheckCircle2 size={16} />
                    {completed ? '已完成' : '标记完成'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCompleteAndContinue}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-950 px-6 text-sm font-semibold text-white transition-colors hover:bg-violet-700 sm:flex-none"
                >
                  {!user
                    ? nextLesson
                      ? '继续下一节'
                      : '完成学习'
                    : nextLesson
                      ? '完成并继续'
                      : completed
                        ? '再次回顾'
                        : '完成本节'}
                  <ArrowRight size={16} />
                </button>
              </div>
            </footer>
          </article>
        </main>
      </div>

      {regenerateOpen && (
        <LessonRegenerateModal
          courseId={course.id}
          lesson={lesson}
          onClose={() => setRegenerateOpen(false)}
          onSaved={handleLessonRegenerated}
        />
      )}

      {historyOpen && (
        <LessonHistoryModal
          courseId={course.id}
          lesson={lesson}
          onClose={() => setHistoryOpen(false)}
          onRestored={handleLessonRestored}
        />
      )}
    </div>
  );
}
