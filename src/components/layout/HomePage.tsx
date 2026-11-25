import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Compass,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { CourseGenerator } from '@/components/learning/CourseGenerator';
import { CourseArtwork } from '@/components/learning/CourseArtwork';
import { CourseCard } from '@/components/learning/CourseCard';
import { CourseEditorModal } from '@/components/learning/CourseEditorModal';
import { DeleteCourseModal } from '@/components/learning/DeleteCourseModal';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { getContinueLesson, getCourseProgress } from '@/lib/learning';
import { loadDraft } from '@/lib/courseDraft';
import { learningApi } from '@/lib/learningApi';
import type { Course } from '@/types/learning';

export function HomePage() {
  const { courses } = useLearning();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
  const [dueReviews, setDueReviews] = useState(0);
  const [hasDraft] = useState(() => Boolean(loadDraft(user?.id)));

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    learningApi
      .getDueReviews()
      .then((items) => {
        if (!cancelled) setDueReviews(items.length);
      })
      .catch(() => {
        if (!cancelled) setDueReviews(0);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (searchParams.get('create') !== '1') return;
    const timer = window.setTimeout(() => {
      document
        .getElementById('course-generator')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('course-topic')?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  const continueCourse = useMemo(
    () =>
      user
        ? (courses
            .filter((course) => getCourseProgress(course) > 0 && getCourseProgress(course) < 100)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? courses[0])
        : undefined,
    [courses, user]
  );
  const completedLessons = courses.reduce(
    (total, course) => total + course.completedLessonIds.length,
    0
  );
  const totalLessons = courses.reduce((total, course) => total + course.lessons.length, 0);
  const today = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());

  return (
    <div className="mx-auto max-w-[1380px] px-5 pb-16 pt-8 sm:px-8 lg:px-10 lg:pt-10 xl:px-12">
      <header className="mb-9 flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
            Personal learning studio
          </p>
          <p className="mt-1.5 text-xs text-zinc-400">{today}</p>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-[11px] font-medium text-zinc-500 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-lime-500" />
          {user ? '学习空间已同步' : '匿名浏览共享课程'}
        </div>
      </header>

      <section className="mb-8 grid items-end gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <h1 className="max-w-3xl text-[38px] font-bold leading-[1.15] tracking-[-0.045em] text-zinc-950 sm:text-[48px] xl:text-[54px]">
            把好奇心，变成
            <br />
            一场
            <span className="relative ml-2 inline-block text-violet-700">
              有方向的学习
              <svg
                className="absolute -bottom-2 left-0 w-full"
                viewBox="0 0 280 12"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 8.5C72 2.5 177 2 277 6.5"
                  stroke="#c4b5fd"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            。
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-zinc-500 sm:text-[15px]">
            不必先成为专家。从一个主题开始，让概念、案例与练习组成你的专属课程。
          </p>
        </div>
        <div className="hidden items-center gap-3 pb-1 lg:flex">
          <div className="rounded-2xl border border-zinc-200 bg-white px-5 py-3.5">
            <p className="text-2xl font-bold tracking-tight">
              {courses.length}
              <span className="ml-1 text-xs font-medium text-zinc-400">门</span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">{user ? '可学课程' : '共享课程'}</p>
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white px-5 py-3.5">
            <p className="text-2xl font-bold tracking-tight">
              {user ? completedLessons : totalLessons}
              <span className="ml-1 text-xs font-medium text-zinc-400">节</span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">{user ? '完成学习' : '共享章节'}</p>
          </div>
        </div>
      </section>

      <CourseGenerator />

      {hasDraft && (
        <Link
          to="/draft"
          className="mt-6 flex flex-col gap-4 rounded-[22px] border border-violet-200 bg-[#faf8ff] p-5 transition-colors hover:border-violet-300 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <Sparkles size={18} />
            </span>
            <div>
              <p className="text-sm font-bold text-zinc-900">有一份未确认的课程草稿</p>
              <p className="mt-1 text-xs leading-6 text-zinc-500">
                继续补充完善，满意后再保存到内容库。
              </p>
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700">
            继续审阅
            <ArrowRight size={14} />
          </span>
        </Link>
      )}

      {user && dueReviews > 0 && (
        <Link
          to="/review"
          className="mt-6 flex flex-col gap-4 rounded-[22px] border border-lime-200 bg-[#f4f9e9] p-5 transition-colors hover:border-lime-300 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-200 text-lime-900">
              <RotateCcw size={18} />
            </span>
            <div>
              <p className="text-sm font-bold text-zinc-900">
                今天有 {dueReviews} 个知识点该复习了
              </p>
              <p className="mt-1 text-xs leading-6 text-zinc-500">
                按间隔做一次提取，大约 3 分钟，不用重新看完整节课。
              </p>
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-lime-800">
            开始复习
            <ArrowRight size={14} />
          </span>
        </Link>
      )}

      {continueCourse && (
        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                Pick up where you left off
              </p>
              <h2 className="text-xl font-bold tracking-tight">继续你的学习</h2>
            </div>
            <Link
              to="/library"
              className="flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-violet-700"
            >
              全部课程
              <ArrowRight size={14} />
            </Link>
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
            <article className="grid overflow-hidden rounded-[22px] border border-zinc-200 bg-white sm:grid-cols-[210px_1fr]">
              <CourseArtwork accent={continueCourse.accent} icon={continueCourse.icon} compact />
              <div className="flex flex-col justify-center p-6">
                <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                  <span className="rounded-full bg-violet-50 px-2 py-1 text-violet-700">
                    {continueCourse.category}
                  </span>
                  <span>{continueCourse.difficulty}</span>
                </div>
                <h3 className="mt-3 text-xl font-bold tracking-tight">{continueCourse.title}</h3>
                <p className="mt-2 line-clamp-1 text-xs text-zinc-400">
                  下一节：{getContinueLesson(continueCourse).title}
                </p>
                <div className="mt-5 flex items-center gap-4">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className="h-full rounded-full bg-violet-600"
                      style={{ width: `${getCourseProgress(continueCourse)}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-zinc-500">
                    {getCourseProgress(continueCourse)}%
                  </span>
                </div>
                <Link
                  to={`/learn/${continueCourse.id}/${getContinueLesson(continueCourse).id}`}
                  className="mt-5 flex h-10 w-fit items-center gap-2 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-700"
                >
                  <Play size={14} fill="currentColor" />
                  继续学习
                </Link>
              </div>
            </article>

            <aside className="rounded-[22px] bg-zinc-950 p-6 text-white">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10">
                  <Flame size={18} className="text-lime-300" />
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  Learning pulse
                </span>
              </div>
              <p className="mt-6 text-sm leading-6 text-zinc-400">你的学习宇宙正在生长</p>
              <p className="mt-1 text-3xl font-bold tracking-tight">
                {completedLessons}
                <span className="ml-2 text-sm font-medium text-zinc-500">/ {totalLessons} 节</span>
              </p>
              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-5">
                <div>
                  <BookOpen size={15} className="mb-2 text-violet-300" />
                  <p className="text-lg font-semibold">{courses.length}</p>
                  <p className="text-[10px] text-zinc-500">课程内容</p>
                </div>
                <div>
                  <CheckCircle2 size={15} className="mb-2 text-lime-300" />
                  <p className="text-lg font-semibold">
                    {courses.filter((course) => getCourseProgress(course) === 100).length}
                  </p>
                  <p className="text-[10px] text-zinc-500">完成课程</p>
                </div>
                <div>
                  <Compass size={15} className="mb-2 text-orange-300" />
                  <p className="text-lg font-semibold">
                    {new Set(courses.map((course) => course.category)).size}
                  </p>
                  <p className="text-[10px] text-zinc-500">探索领域</p>
                </div>
              </div>
            </aside>
          </div>
        </section>
      )}

      <section className="mt-12">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-400">
              Explore something new
            </p>
            <h2 className="text-xl font-bold tracking-tight">发现新的知识领域</h2>
          </div>
          <Link
            to="/library"
            className="flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-violet-700"
          >
            浏览内容库
            <ArrowRight size={14} />
          </Link>
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {courses.slice(0, 3).map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onEdit={setEditingCourse}
              onDelete={setDeletingCourse}
            />
          ))}
        </div>
        {courses.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-300 py-12 text-center text-sm text-zinc-400">
            <Sparkles className="mx-auto mb-3" />
            从上方输入一个主题，创建你的第一门课程。
          </div>
        )}
      </section>

      <footer className="mt-14 flex items-center justify-between border-t border-zinc-200 pt-6 text-[11px] text-zinc-400">
        <span>知序 · 让每一份好奇都有序生长</span>
        <span className="flex items-center gap-1.5">
          <Clock3 size={12} />
          随时开始，随时继续
        </span>
      </footer>

      {editingCourse && (
        <CourseEditorModal course={editingCourse} onClose={() => setEditingCourse(null)} />
      )}
      {deletingCourse && (
        <DeleteCourseModal course={deletingCourse} onClose={() => setDeletingCourse(null)} />
      )}
    </div>
  );
}
