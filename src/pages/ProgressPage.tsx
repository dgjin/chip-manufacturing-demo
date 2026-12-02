import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  Compass,
  Layers3,
  RotateCcw,
  Target,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourseArtwork } from '@/components/learning/CourseArtwork';
import { LearningEffectCard } from '@/components/learning/LearningEffectCard';
import { LearningMap } from '@/components/learning/LearningMap';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { getContinueLesson, getCourseProgress } from '@/lib/learning';
import { learningApi } from '@/lib/learningApi';
import type { LearningAnalytics, LearningEffectCourse, LearningGraph } from '@/types/learning';

export function ProgressPage() {
  const { courses } = useLearning();
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState<LearningAnalytics | null>(null);
  const [graph, setGraph] = useState<LearningGraph | null>(null);
  const [effect, setEffect] = useState<LearningEffectCourse[]>([]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    learningApi
      .getAnalytics()
      .then((value) => {
        if (!cancelled) setAnalytics(value);
      })
      .catch(() => {
        if (!cancelled) setAnalytics(null);
      });
    learningApi
      .getGraph()
      .then((value) => {
        if (!cancelled) setGraph(value);
      })
      .catch(() => {
        if (!cancelled) setGraph(null);
      });
    learningApi
      .getEffect()
      .then((value) => {
        if (!cancelled) setEffect(value);
      })
      .catch(() => {
        if (!cancelled) setEffect([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-[1280px] px-5 pb-16 pt-9 sm:px-8 lg:px-10 lg:pt-11 xl:px-12">
        <header>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
            Your learning journey
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.04em]">学习统计</h1>
          <p className="mt-3 text-sm text-zinc-500">不追求赶进度，只记录每一次真实的理解。</p>
        </header>
        <section className="mt-9 overflow-hidden rounded-[26px] bg-zinc-950 p-7 text-white sm:p-10">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-lime-300">
            <Target size={21} />
          </span>
          <h2 className="mt-7 max-w-lg text-3xl font-bold tracking-tight">
            登录后，让每一步都有记录。
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-400">
            匿名用户可以完整学习共享课程和参与测验，但不会写入个人学习数据。登录后，课程进度、学习时长、收藏与笔记将独立保存在你的账号中。
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/auth?from=%2Fprogress"
              className="flex h-12 items-center justify-center rounded-xl bg-lime-300 px-6 text-sm font-semibold text-zinc-950 transition-colors hover:bg-lime-200"
            >
              登录 / 注册
            </Link>
            <Link
              to="/library"
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              先浏览共享课程
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const totalLessons = courses.reduce((sum, course) => sum + course.lessons.length, 0);
  const completedLessons = courses.reduce(
    (sum, course) => sum + course.completedLessonIds.length,
    0
  );
  const completedCourses = courses.filter((course) => getCourseProgress(course) === 100).length;
  const overallProgress = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const studiedMinutes = courses.reduce(
    (sum, course) =>
      sum +
      course.lessons
        .filter((lesson) => course.completedLessonIds.includes(lesson.id))
        .reduce((value, lesson) => value + lesson.duration, 0),
    0
  );
  const categories = [...new Set(courses.map((course) => course.category))]
    .map((category) => {
      const categoryCourses = courses.filter((course) => course.category === category);
      const total = categoryCourses.reduce((sum, course) => sum + course.lessons.length, 0);
      const done = categoryCourses.reduce(
        (sum, course) => sum + course.completedLessonIds.length,
        0
      );
      return {
        category,
        count: categoryCourses.length,
        progress: total ? Math.round((done / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);
  const activeCourses = [...courses]
    .filter((course) => getCourseProgress(course) < 100)
    .sort((a, b) => getCourseProgress(b) - getCourseProgress(a));

  return (
    <div className="mx-auto max-w-[1280px] px-5 pb-16 pt-9 sm:px-8 lg:px-10 lg:pt-11 xl:px-12">
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Your learning journey
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-0.04em]">学习统计</h1>
        <p className="mt-3 text-sm text-zinc-500">不追求赶进度，只记录每一次真实的理解。</p>
      </header>

      <section className="mt-9 overflow-hidden rounded-[26px] bg-zinc-950 p-6 text-white sm:p-8">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-lime-300">
              <Target size={13} />
              总体学习进度
            </span>
            <h2 className="mt-5 text-3xl font-bold tracking-tight">每一步，都算数。</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-zinc-400">
              你已经完成 {completedLessons} 节学习。保持自己的节奏，知识会在回顾与实践中连成网络。
            </p>
          </div>
          <div className="flex items-center gap-7">
            <div
              className="relative flex h-32 w-32 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#bef264 ${overallProgress * 3.6}deg, rgba(255,255,255,.1) 0deg)`,
              }}
            >
              <div className="flex h-[106px] w-[106px] flex-col items-center justify-center rounded-full bg-zinc-950">
                <span className="text-3xl font-bold">{overallProgress}%</span>
                <span className="mt-1 text-[10px] text-zinc-500">全部内容</span>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-5 border-t border-white/10 pt-6 sm:grid-cols-4">
          <div>
            <BookOpen size={17} className="mb-3 text-violet-300" />
            <p className="text-2xl font-bold">{courses.length}</p>
            <p className="mt-1 text-[11px] text-zinc-500">课程总数</p>
          </div>
          <div>
            <CheckCircle2 size={17} className="mb-3 text-lime-300" />
            <p className="text-2xl font-bold">{completedLessons}</p>
            <p className="mt-1 text-[11px] text-zinc-500">已完成小节</p>
          </div>
          <div>
            <Clock3 size={17} className="mb-3 text-orange-300" />
            <p className="text-2xl font-bold">
              {studiedMinutes}
              <span className="ml-1 text-xs font-medium text-zinc-500">min</span>
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">预计学习时长</p>
          </div>
          <div>
            <Award size={17} className="mb-3 text-rose-300" />
            <p className="text-2xl font-bold">{completedCourses}</p>
            <p className="mt-1 text-[11px] text-zinc-500">完成课程</p>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[22px] border border-zinc-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
            First attempt
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight">
            {analytics?.firstAttempts
              ? `${Math.round(analytics.firstAttemptAccuracy * 100)}%`
              : '—'}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            首答正确率 · {analytics?.firstAttempts ?? 0} 道首答题
          </p>
        </div>
        <div className="rounded-[22px] border border-zinc-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
            Practice
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{analytics?.attempts ?? 0}</p>
          <p className="mt-1 text-[11px] text-zinc-500">
            累计作答 · 近 7 天 {analytics?.attemptsLast7Days ?? 0} 次
          </p>
        </div>
        <Link
          to="/review"
          className="rounded-[22px] border border-lime-200 bg-[#f4f9e9] p-5 transition-colors hover:border-lime-300"
        >
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-lime-800">
            <RotateCcw size={12} />
            Due review
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight">{analytics?.dueReviews ?? 0}</p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500">
            今日待复习 · 去复习
            <ArrowRight size={12} />
          </p>
        </Link>
        <div className="rounded-[22px] border border-zinc-200 bg-white p-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">Review</p>
          <p className="mt-2 text-3xl font-bold tracking-tight">
            {analytics?.reviewTotal ? `${Math.round(analytics.reviewCompletionRate * 100)}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            复习完成率 · {analytics?.reviewReviewed ?? 0}/{analytics?.reviewTotal ?? 0} 条
          </p>
        </div>
      </section>

      {analytics ? (
        <section className="mt-6 rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                Mastery
              </p>
              <h2 className="mt-1 text-base font-bold tracking-tight">按课程看掌握度</h2>
            </div>
            <p className="text-[11px] text-zinc-400">首答正确率 · 完成节数 · 作答次数</p>
          </div>

          {analytics.perCourse.length ? (
            <div className="mt-4 space-y-2.5">
              {analytics.perCourse.map((item) => {
                const percent = item.lessons
                  ? Math.round((item.completed / item.lessons) * 100)
                  : 0;
                return (
                  <div
                    key={item.courseId}
                    className="rounded-xl border border-zinc-100 bg-zinc-50/60 px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/learn/${item.courseId}`}
                        className="min-w-0 truncate text-sm font-semibold text-zinc-800 hover:text-violet-700"
                      >
                        {item.title}
                      </Link>
                      <span className="shrink-0 text-[11px] text-zinc-500">
                        {item.accuracy === null
                          ? '未作答'
                          : `首答 ${Math.round(item.accuracy * 100)}%`}
                        {' · '}
                        完成 {item.completed}/{item.lessons} 节 · 作答 {item.attempts} 次
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
                      <div
                        className="h-full rounded-full bg-violet-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-xs leading-6 text-zinc-400">
              做过题或学完一节之后，这里会按课程显示掌握度；现在还没有可统计的记录。
            </p>
          )}

          <div className="mt-6">
            <p className="text-[11px] font-semibold text-zinc-500">近 14 天作答</p>
            {analytics.daily.length ? (
              <>
                <div className="mt-2 flex h-16 items-end gap-1.5">
                  {analytics.daily.map((day) => {
                    const max = Math.max(...analytics.daily.map((entry) => entry.count), 1);
                    return (
                      <div
                        key={day.date}
                        className={`flex-1 rounded-t ${day.count ? 'bg-violet-400' : 'bg-zinc-100'}`}
                        style={{
                          height: `${day.count ? Math.max(8, (day.count / max) * 100) : 4}%`,
                        }}
                        title={`${day.date}：${day.count} 次`}
                      />
                    );
                  })}
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-zinc-400">
                  <span>14 天前</span>
                  <span>今天</span>
                </div>
              </>
            ) : (
              <p className="mt-2 text-xs text-zinc-400">最近两周还没有作答记录。</p>
            )}
          </div>
        </section>
      ) : null}

      <div className="mt-8 grid gap-7 lg:grid-cols-[1.45fr_1fr]">
        {graph ? <LearningMap graph={graph} /> : null}
        <LearningEffectCard effect={effect} />

        <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
                Course progress
              </p>
              <h2 className="mt-1 text-lg font-bold">课程进度</h2>
            </div>
            <Link
              to="/library"
              className="text-xs font-semibold text-zinc-400 hover:text-violet-700"
            >
              管理课程
            </Link>
          </div>
          <div className="space-y-3">
            {activeCourses.slice(0, 4).map((course) => {
              const progress = getCourseProgress(course);
              return (
                <Link
                  key={course.id}
                  to={`/learn/${course.id}/${getContinueLesson(course).id}`}
                  className="flex items-center gap-4 rounded-2xl border border-zinc-100 p-3 transition-colors hover:border-violet-200 hover:bg-violet-50/30"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                    <CourseArtwork accent={course.accent} icon={course.icon} compact />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3">
                      <p className="truncate text-sm font-semibold">{course.title}</p>
                      <span className="text-xs font-bold text-violet-700">{progress}%</span>
                    </div>
                    <p className="mt-1 text-[10px] text-zinc-400">
                      {course.completedLessonIds.length}/{course.lessons.length} 节 ·{' '}
                      {course.category}
                    </p>
                    <div className="mt-3 h-1.5 rounded-full bg-zinc-100">
                      <div
                        className="h-full rounded-full bg-violet-600"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                  <ArrowRight size={15} className="shrink-0 text-zinc-300" />
                </Link>
              );
            })}
            {activeCourses.length === 0 && (
              <div className="py-12 text-center text-sm text-zinc-400">
                <CheckCircle2 className="mx-auto mb-3 text-emerald-500" />
                所有课程都已完成，值得庆祝。
              </div>
            )}
          </div>
        </section>

        <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              Knowledge map
            </p>
            <h2 className="mt-1 text-lg font-bold">知识领域分布</h2>
          </div>
          <div className="mt-6 space-y-5">
            {categories.map((item, index) => {
              const colors = [
                'bg-violet-500',
                'bg-blue-500',
                'bg-orange-400',
                'bg-emerald-500',
                'bg-rose-400',
                'bg-cyan-500',
              ];
              return (
                <div key={item.category}>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-zinc-600">
                      <Compass size={13} className="text-zinc-300" />
                      {item.category}
                      <span className="text-[10px] text-zinc-300">{item.count} 门</span>
                    </span>
                    <span className="font-semibold text-zinc-500">{item.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full ${colors[index % colors.length]}`}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {categories.length === 0 && (
              <div className="py-12 text-center text-sm text-zinc-400">
                <Layers3 className="mx-auto mb-3" />
                创建课程后，这里会形成你的知识地图。
              </div>
            )}
          </div>
          <div className="mt-7 rounded-2xl bg-violet-50 p-4">
            <p className="text-xs font-semibold text-violet-900">下一步的小建议</p>
            <p className="mt-1.5 text-[11px] leading-5 text-violet-700/70">
              尝试从一个熟悉的领域迁移到新主题，不同知识之间的连接会让理解更牢固。
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
