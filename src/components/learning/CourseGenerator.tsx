import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  FileUp,
  LoaderCircle,
  LockKeyhole,
  Settings2,
  Sparkles,
  WandSparkles,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { withOriginalCourseMedia } from '@/data/lessonMedia';
import { loadDraft, saveDraft } from '@/lib/courseDraft';
import { aiApi } from '@/lib/learningApi';
import { defaultCategories, difficultyOptions, topicSuggestions } from '@/lib/courseGenerator';
import { sourceTypeOptions } from '@/types/learning';
import { looksTechnical } from '../../../server/topicRules.js';
import type {
  Difficulty,
  ExtractedDocument,
  GenerationJob,
  ModelConfig,
  SourceType,
} from '@/types/learning';

const PENDING_JOB_KEY = 'zhixu-generation-job';

function readPendingJob(): { jobId: string; topic: string } | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_JOB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { jobId?: unknown; topic?: unknown };
    if (typeof parsed.jobId !== 'string') return null;
    return { jobId: parsed.jobId, topic: typeof parsed.topic === 'string' ? parsed.topic : '' };
  } catch {
    return null;
  }
}

function clearPendingJob() {
  window.sessionStorage.removeItem(PENDING_JOB_KEY);
}

export function CourseGenerator() {
  const { user } = useAuth();
  const { notify } = useLearning();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const [pendingJob] = useState(readPendingJob);
  const [topic, setTopic] = useState(pendingJob?.topic ?? '');
  const [category, setCategory] = useState('自动识别');
  const [difficulty, setDifficulty] = useState<Difficulty>('入门');
  const [lessonCount, setLessonCount] = useState(4);
  const [prompt, setPrompt] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(Boolean(pendingJob));
  const [jobId, setJobId] = useState<string | null>(pendingJob?.jobId ?? null);
  const [progress, setProgress] = useState<GenerationJob | null>(null);
  const [modelConfig, setModelConfig] = useState<ModelConfig | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [sourceMode, setSourceMode] = useState<'upload' | 'auto' | 'none' | null>(null);
  const [sourceDocument, setSourceDocument] = useState<ExtractedDocument | null>(null);
  const [sourceType, setSourceType] = useState<SourceType | ''>('');
  const [sourcePublisher, setSourcePublisher] = useState('');
  const [sourcePublishedAt, setSourcePublishedAt] = useState('');
  const [sourceAcknowledged, setSourceAcknowledged] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [documentUploading, setDocumentUploading] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    aiApi
      .getConfig()
      .then((config) => {
        if (!cancelled) setModelConfig(config);
      })
      .catch(() => {
        if (!cancelled) setModelConfig(null);
      })
      .finally(() => {
        if (!cancelled) setConfigLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const handleFocus = () => inputRef.current?.focus();
    window.addEventListener('zhixu:focus-generator', handleFocus);
    return () => window.removeEventListener('zhixu:focus-generator', handleFocus);
  }, []);

  const resetSourceMetadata = () => {
    setSourceUrl('');
    setSourceType('');
    setSourcePublisher('');
    setSourcePublishedAt('');
    setSourceAcknowledged(false);
  };

  const handleDocumentSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    resetSourceMetadata();
    if (file.size > 12 * 1024 * 1024) {
      setSourceDocument(null);
      setError('文档不能超过 12 MB，请压缩或拆分后重试');
      event.target.value = '';
      return;
    }
    setSourceDocument(null);
    setDocumentUploading(true);
    try {
      const document = await aiApi.extractDocument(file);
      setSourceDocument(document);
      if (!topic.trim()) {
        setTopic(
          file.name
            .replace(/\.(pdf|docx?)$/i, '')
            .trim()
            .slice(0, 200)
        );
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '文档解析失败，请重新选择文件');
    } finally {
      setDocumentUploading(false);
      event.target.value = '';
    }
  };

  const removeDocument = () => {
    setSourceDocument(null);
    resetSourceMetadata();
    setError('');
    if (documentInputRef.current) documentInputRef.current.value = '';
  };

  const fetchSourceUrl = async () => {
    if (!sourceUrl.trim()) {
      setError('先粘贴公开资料的网页地址');
      return;
    }
    setFetchingUrl(true);
    setError('');
    try {
      const document = await aiApi.fetchWebSource(sourceUrl.trim());
      setSourceDocument(document);
      resetSourceMetadata();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '网页抓取失败，请重试');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!topic.trim()) {
      setError('先写下一个你想学习的主题吧');
      inputRef.current?.focus();
      return;
    }
    if (!modelConfig) {
      setError(configLoaded ? '请先到「我的账号」配置大模型后再生成' : '正在读取模型配置，请稍候');
      return;
    }
    if (loadDraft(user?.id)) {
      setError('你还有一份未确认的课程草稿，请先到草稿页确认或放弃');
      return;
    }
    if (technicalTopic && mode === 'none') {
      setError(
        '技术/工艺类主题请选择「上传权威资料」或「AI 联网检索」；没有来源时不生成，以免编造参数和结论。'
      );
      return;
    }
    if (technicalTopic && mode === 'upload' && !sourceDocument) {
      setError('技术/工艺类主题需要先上传权威资料；没有来源时不生成，以免编造参数和结论。');
      return;
    }
    if (sourceDocument) {
      if (!sourceType) {
        setError('请选择资料类型');
        return;
      }
      if (!sourcePublisher.trim()) {
        setError('请填写发布机构、出版社或版本');
        return;
      }
      if (!sourcePublishedAt.trim()) {
        setError('请填写发布年份或版本，方便读者核对来源');
        return;
      }
      if (!sourceAcknowledged) {
        setError('请确认这份资料与主题相关、来源可靠，并允许保存被引用的短片段');
        return;
      }
    }
    setError('');
    setProgress(null);
    setGenerating(true);
    try {
      const id = await aiApi.startGeneration({
        topic,
        category: category === '自动识别' ? '' : category,
        difficulty,
        lessonCount,
        prompt,
        research: mode === 'auto',
        sourceDocument: sourceDocument
          ? {
              name: sourceDocument.name,
              text: sourceDocument.text,
              type: sourceType as SourceType,
              publisher: sourcePublisher.trim(),
              ...(sourcePublishedAt.trim() ? { publishedAt: sourcePublishedAt.trim() } : {}),
            }
          : undefined,
      });
      window.sessionStorage.setItem(PENDING_JOB_KEY, JSON.stringify({ jobId: id, topic }));
      setJobId(id);
    } catch (reason) {
      setGenerating(false);
      setError(reason instanceof Error ? reason.message : '生成暂时没有开始，请再试一次');
    }
  };

  const handleCancelGeneration = () => {
    clearPendingJob();
    if (jobId) void aiApi.cancelGeneration(jobId).catch(() => undefined);
    setJobId(null);
    setProgress(null);
    setGenerating(false);
    notify('已取消生成');
  };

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
          clearPendingJob();
          const course = withOriginalCourseMedia(job.course);
          const now = new Date().toISOString();
          if (user) saveDraft(user.id, { course, rounds: [], createdAt: now, updatedAt: now });
          notify('课程草稿已生成，确认后保存到内容库');
          setJobId(null);
          setProgress(null);
          setGenerating(false);
          navigate('/draft');
        } else if (job.status === 'failed') {
          finished = true;
          clearPendingJob();
          setJobId(null);
          setGenerating(false);
          setError(job.error || '生成失败，请重试');
        } else if (job.status === 'cancelled') {
          finished = true;
          clearPendingJob();
          setJobId(null);
          setProgress(null);
          setGenerating(false);
          notify('已取消生成');
        }
      } catch (reason) {
        if (cancelled || finished) return;
        finished = true;
        clearPendingJob();
        setJobId(null);
        setGenerating(false);
        setError(reason instanceof Error ? reason.message : '生成进度读取失败，请重试');
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [jobId, user, notify, navigate]);

  const stageIndex =
    !progress || progress.stage === 'outline' ? 0 : progress.stage === 'lessons' ? 1 : 2;
  const totalLessons = progress?.total ?? 0;
  const completedLessons = progress?.completed ?? 0;
  const percent = totalLessons
    ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
    : 8;

  if (!user) {
    return (
      <section
        id="course-generator"
        className="flex flex-col items-start gap-5 rounded-[24px] border border-violet-200 bg-violet-50/60 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7"
      >
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white">
            <LockKeyhole size={20} />
          </span>
          <div>
            <h2 className="text-base font-bold text-zinc-900">登录后创建你的私有课程</h2>
            <p className="mt-1.5 max-w-lg text-xs leading-6 text-zinc-500">
              新课程默认仅自己可见，你可以随时共享。无需注册也能学习内容库中的共享课程。
            </p>
          </div>
        </div>
        <Link
          to="/auth?from=%2F%3Fcreate%3D1"
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-zinc-950 px-5 text-xs font-semibold text-white hover:bg-violet-700"
        >
          登录 / 注册
          <ArrowRight size={15} />
        </Link>
      </section>
    );
  }

  const technicalTopic = looksTechnical(topic, category === '自动识别' ? '' : category);
  // 没手动选过时：技术/工艺类默认走联网检索，其他主题默认上传
  const mode = sourceMode ?? (technicalTopic ? 'auto' : 'upload');
  const sourceBlocked = Boolean(
    technicalTopic && (mode === 'none' || (mode === 'upload' && !sourceDocument))
  );

  return (
    <>
      <section
        id="course-generator"
        className="overflow-hidden rounded-[24px] border border-zinc-200 bg-white shadow-[0_8px_30px_rgba(35,35,25,0.04)]"
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <WandSparkles size={16} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-zinc-900">智能学习设计师</h2>
              <p className="hidden text-[11px] text-zinc-400 sm:block">
                输入主题或导入文档，逐节生成讲解、案例、动画与练习
              </p>
            </div>
          </div>
          <Link
            to="/account"
            className="flex min-h-9 max-w-40 items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 text-[10px] font-semibold text-violet-700 transition-colors hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            aria-label="到我的账号配置大模型"
            title="到「我的账号」维护大模型配置"
          >
            <Settings2 size={12} className="shrink-0" />
            <span className="truncate">{modelConfig?.model || '去配置模型'}</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7">
          <label htmlFor="course-topic" className="mb-2 block text-xs font-semibold text-zinc-500">
            你想学习什么？
          </label>
          <textarea
            ref={inputRef}
            id="course-topic"
            value={topic}
            onChange={(event) => {
              setTopic(event.target.value);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={2}
            placeholder="例如：用通俗案例理解量子计算，适合零基础…"
            className="min-h-[76px] w-full resize-none rounded-xl bg-transparent text-xl font-medium leading-8 tracking-tight text-zinc-900 outline-none placeholder:text-zinc-300 sm:text-2xl"
            aria-describedby={error ? 'topic-error' : 'topic-hint'}
          />
          {error ? (
            <p id="topic-error" className="mt-1 text-xs font-medium text-red-600">
              {error}
            </p>
          ) : (
            <p id="topic-hint" className="sr-only">
              输入学习主题，按回车生成课程
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] text-zinc-400">试试这些</span>
            {topicSuggestions.slice(0, 4).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setTopic(suggestion)}
                className="rounded-full border border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-500 transition-colors hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              >
                {suggestion}
              </button>
            ))}
          </div>

          <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-zinc-600">资料来源</p>
              {technicalTopic ? (
                <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-100">
                  检测到技术 / 工艺类主题
                </span>
              ) : null}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setSourceMode('upload')}
                aria-pressed={mode === 'upload'}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  sourceMode === 'upload'
                    ? 'border-violet-300 bg-violet-50/70'
                    : 'border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <span className="block text-[11px] font-semibold text-zinc-800">上传权威资料</span>
                <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500">
                  标准、教材、设备手册、专利或公开网页；技术/工艺类必须
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('auto')}
                aria-pressed={mode === 'auto'}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  mode === 'auto'
                    ? 'border-violet-300 bg-violet-50/70'
                    : 'border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <span className="block text-[11px] font-semibold text-zinc-800">AI 联网检索</span>
                <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500">
                  自动检索公开网页并逐段引用；检索不到就停下，不编造
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('none')}
                aria-pressed={mode === 'none'}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  mode === 'none'
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <span className="block text-[11px] font-semibold text-zinc-800">不上传资料</span>
                <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500">
                  只适合通识类主题；技术/工艺类不会生成
                </span>
              </button>
            </div>
            <ul className="mt-2.5 grid gap-1 text-[10px] leading-4 text-zinc-500 sm:grid-cols-2">
              {[
                mode === 'none'
                  ? '通识模式：不写具体参数、标准与结论'
                  : mode === 'auto'
                    ? '先联网检索公开资料，再按 3 段讲解 + 案例 + 练习逐段引用'
                    : '每节 3 段讲解 + 案例 + 练习，讲解段要么逐字引用、要么标注推断',
                '2 段动画（原理 + 生产过程），带分镜与读屏描述',
                '3–5 道测验、2–4 条可检验目标、3–5 条要点',
                '参数必须交代口径（典型值 / 约 / 属推断）',
              ].map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <Check
                    size={11}
                    className="mt-0.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {mode === 'upload' ? (
            <div className="mt-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-600">
                    导入学习资料{' '}
                    <span className="font-normal text-zinc-400">（技术/工艺类必填）</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-zinc-400">
                    支持 PDF、DOC、DOCX、TXT、MD，最大 12
                    MB；只提取文字，不保存原文件。严格模式下只使用资料中的事实，并保存被引用的短片段用于核对。
                  </p>
                </div>
                <input
                  ref={documentInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md,text/plain,text/markdown,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleDocumentSelected}
                  disabled={documentUploading || generating}
                  className="sr-only"
                  aria-label="选择 PDF、Word、TXT 或 MD 学习资料"
                />
                <button
                  type="button"
                  onClick={() => documentInputRef.current?.click()}
                  disabled={documentUploading || generating}
                  className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-600 transition-colors hover:border-violet-300 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {documentUploading ? (
                    <LoaderCircle size={15} className="animate-spin" />
                  ) : (
                    <FileUp size={15} />
                  )}
                  {documentUploading ? '正在提取文字…' : sourceDocument ? '更换文档' : '选择文档'}
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  maxLength={2000}
                  placeholder="或粘贴公开资料 URL（http/https）"
                  aria-label="公开资料网页地址"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 text-xs outline-none placeholder:text-zinc-300 focus:border-violet-400"
                />
                <button
                  type="button"
                  onClick={() => void fetchSourceUrl()}
                  disabled={fetchingUrl || documentUploading || generating}
                  className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-[11px] font-semibold text-zinc-600 hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                >
                  {fetchingUrl ? '抓取中…' : '抓取网页'}
                </button>
              </div>
              <p className="mt-1.5 text-[10px] leading-5 text-zinc-400">
                只抓取公开 HTML/纯文本，仍要填写来源类型与出版方；不要用需要登录的内网页面。
              </p>

              {sourceDocument && (
                <>
                  <div
                    className="mt-3 flex min-h-12 items-center gap-3 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2"
                    role="status"
                  >
                    <FileText size={18} className="shrink-0 text-emerald-700" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xs font-semibold text-zinc-700"
                        title={sourceDocument.name}
                      >
                        {sourceDocument.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-700">
                        <Check size={11} aria-hidden="true" />
                        已提取 {sourceDocument.characterCount.toLocaleString('zh-CN')} 字符
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={removeDocument}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                      aria-label={`移除文档 ${sourceDocument.name}`}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 rounded-lg border border-zinc-200 bg-white p-3">
                    <p className="text-[11px] font-semibold text-zinc-600">
                      来源信息 <span className="font-normal text-rose-600">（必填）</span>
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select
                        value={sourceType}
                        onChange={(event) => setSourceType(event.target.value as SourceType | '')}
                        aria-label="资料类型"
                        className="h-10 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-600 outline-none focus:border-violet-400"
                      >
                        <option value="">选择资料类型</option>
                        {sourceTypeOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <input
                        value={sourcePublisher}
                        onChange={(event) => setSourcePublisher(event.target.value)}
                        maxLength={120}
                        placeholder="发布机构/出版社/版本，如 SEMI、机械工业出版社"
                        aria-label="发布机构或出版社"
                        className="h-10 rounded-lg border border-zinc-200 px-2.5 text-xs outline-none placeholder:text-zinc-300 focus:border-violet-400"
                      />
                    </div>
                    <input
                      value={sourcePublishedAt}
                      onChange={(event) => setSourcePublishedAt(event.target.value)}
                      maxLength={40}
                      placeholder="发布年份/版本（必填），如 2024、第 3 版、2025-11-29"
                      aria-label="发布年份或版本"
                      className="h-10 w-full rounded-lg border border-zinc-200 px-2.5 text-xs outline-none placeholder:text-zinc-300 focus:border-violet-400"
                    />
                    <label className="flex items-start gap-2 text-[10px] leading-4 text-zinc-500">
                      <input
                        type="checkbox"
                        checked={sourceAcknowledged}
                        onChange={(event) => setSourceAcknowledged(event.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-violet-600"
                      />
                      我确认这份资料与主题相关、来源可靠，并同意保存被引用的短片段用于核对。
                    </label>
                  </div>
                </>
              )}
            </div>
          ) : mode === 'auto' ? (
            <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-3 text-[11px] leading-5 text-violet-900">
              生成时先联网检索公开资料（维基百科、政府与标准机构、高校等），把抓到的原文当作引用来源；
              检索不到就停下并提示你上传文件。生成的是<strong>初稿</strong>
              ，要到草稿页核对引用后才能发布。
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-3 text-[11px] leading-5 text-amber-900">
              {technicalTopic ? (
                <>
                  <strong>不会生成：</strong>
                  这是技术 / 工艺类主题，请选择上传资料或让 AI
                  联网检索，否则不生成，以免编造参数和结论。
                </>
              ) : (
                <>不上传资料时只写通识内容；涉及具体参数、标准与结论的部分不会出现。</>
              )}
            </div>
          )}

          {advanced && (
            <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
              <label
                htmlFor="course-prompt"
                className="mb-2 block text-xs font-semibold text-zinc-600"
              >
                补充提示词 <span className="font-normal text-zinc-400">（选填）</span>
              </label>
              <textarea
                id="course-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={3}
                placeholder="例如：多使用生活中的类比，每节包含一个可完成的小练习，避免复杂公式。"
                className="w-full resize-none rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none placeholder:text-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
          )}

          <div className="mt-6 flex flex-col gap-4 border-t border-zinc-100 pt-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative">
                <span className="sr-only">课程类别</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="h-10 cursor-pointer appearance-none rounded-xl border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-600 outline-none hover:border-zinc-300 focus:border-violet-400"
                >
                  {['自动识别', ...defaultCategories].map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2.5 top-3.5 text-zinc-400"
                />
              </label>
              <label className="relative">
                <span className="sr-only">课程难度</span>
                <select
                  value={difficulty}
                  onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                  className="h-10 cursor-pointer appearance-none rounded-xl border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-600 outline-none hover:border-zinc-300 focus:border-violet-400"
                >
                  {difficultyOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}难度
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2.5 top-3.5 text-zinc-400"
                />
              </label>
              <label className="relative">
                <span className="sr-only">课程节数</span>
                <select
                  value={lessonCount}
                  onChange={(event) => setLessonCount(Number(event.target.value))}
                  className="h-10 cursor-pointer appearance-none rounded-xl border border-zinc-200 bg-white pl-3 pr-8 text-xs font-medium text-zinc-600 outline-none hover:border-zinc-300 focus:border-violet-400"
                >
                  {[3, 4, 5, 6].map((count) => (
                    <option key={count} value={count}>
                      {count} 节微课
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  className="pointer-events-none absolute right-2.5 top-3.5 text-zinc-400"
                />
              </label>
              <button
                type="button"
                onClick={() => setAdvanced((value) => !value)}
                className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${advanced ? 'bg-violet-50 text-violet-700' : 'text-zinc-400 hover:bg-zinc-50 hover:text-zinc-700'}`}
                aria-expanded={advanced}
              >
                <Settings2 size={15} />
                补充要求
              </button>
            </div>
            <button
              type="submit"
              disabled={documentUploading || generating || sourceBlocked}
              title={sourceBlocked ? '技术/工艺类主题需要资料或联网检索' : undefined}
              className="group flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(124,58,237,0.2)] transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Sparkles size={17} />
              {documentUploading ? '等待文档解析' : '生成我的课程'}
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </form>
      </section>

      {generating && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#f6f7f4]/90 p-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generating-title"
        >
          <div className="w-full max-w-sm text-center">
            <div className="relative mx-auto mb-7 flex h-20 w-20 items-center justify-center rounded-[26px] bg-violet-600 text-white shadow-[0_16px_40px_rgba(124,58,237,0.25)]">
              <LoaderCircle size={31} className="animate-spin" strokeWidth={1.7} />
              <span className="absolute -right-2 -top-2 h-5 w-5 rounded-full border-4 border-[#f6f7f4] bg-lime-400" />
            </div>
            <h2 id="generating-title" className="text-2xl font-bold tracking-tight">
              正在为「{topic}」撰写课程
            </h2>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              逐节写具体讲解、案例和动画脚本，通常需要 1–3 分钟。
            </p>
            <div className="mx-auto mt-6 max-w-xs">
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
                <div
                  className="h-full rounded-full bg-violet-600 transition-[width] duration-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-zinc-500">
                {progress?.stage === 'research'
                  ? '正在联网检索公开资料'
                  : progress?.stage === 'lessons' && totalLessons
                    ? `正在写第 ${Math.min(completedLessons + 1, totalLessons)} / ${totalLessons} 节`
                    : progress?.stage === 'saving'
                      ? '正在校验并保存到内容库'
                      : '正在规划章节与学习目标'}
              </p>
            </div>
            <div className="mx-auto mt-6 max-w-xs space-y-3 text-left">
              {[
                sourceDocument ? '梳理文档主线并规划章节' : '分析主题并规划章节与目标',
                '逐节撰写讲解、案例与动画脚本',
                '校验内容深度并保存到内容库',
              ].map((label, index) => (
                <div
                  key={label}
                  className={`flex items-center gap-3 text-sm transition-colors ${stageIndex >= index ? 'text-zinc-800' : 'text-zinc-300'}`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full ${stageIndex > index ? 'bg-lime-200 text-lime-900' : stageIndex === index ? 'bg-violet-100 text-violet-700' : 'bg-zinc-100'}`}
                  >
                    {stageIndex > index ? (
                      <Check size={13} />
                    ) : (
                      <span className="text-[10px] font-bold">{index + 1}</span>
                    )}
                  </span>
                  {label}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCancelGeneration}
              className="mt-7 h-10 rounded-xl border border-zinc-300 bg-white px-5 text-xs font-semibold text-zinc-600 transition-colors hover:border-zinc-400 hover:text-zinc-900"
            >
              取消生成
            </button>
          </div>
        </div>
      )}
    </>
  );
}
