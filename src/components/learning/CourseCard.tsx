import { useAuth } from '@/context/AuthContext';
import {
  ArrowUpRight,
  Clock3,
  Globe2,
  Heart,
  LockKeyhole,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourseArtwork } from '@/components/learning/CourseArtwork';
import { getContinueLesson, getCourseDuration, getCourseProgress } from '@/lib/learning';
import { useLearning } from '@/context/LearningContext';
import type { Course } from '@/types/learning';

interface CourseCardProps {
  course: Course;
  view?: 'grid' | 'list';
  onEdit: (course: Course) => void;
  onDelete: (course: Course) => void;
}

export function CourseCard({ course, view = 'grid', onEdit, onDelete }: CourseCardProps) {
  const { toggleFavorite, toggleCourseVisibility } = useLearning();
  const { user } = useAuth();
  const isOwner = Boolean(user && course.ownerId === user.id);
  const progress = getCourseProgress(course);
  const nextLesson = getContinueLesson(course);
  const isList = view === 'list';

  return (
    <article
      className={`group overflow-hidden rounded-2xl border border-zinc-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_36px_rgba(30,32,25,0.07)] ${isList ? 'sm:grid sm:grid-cols-[180px_1fr]' : ''}`}
    >
      <div className={`relative ${isList ? 'h-36 sm:h-full' : ''}`}>
        <Link to={`/learn/${course.id}/${nextLesson.id}`} tabIndex={-1} aria-hidden="true">
          <CourseArtwork accent={course.accent} icon={course.icon} compact={isList} />
        </Link>
        <div className="absolute left-4 right-16 top-4 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-white/60 bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-zinc-700 backdrop-blur-sm">
            {course.category}
          </span>
          <span
            className={`flex items-center gap-1 rounded-full border border-white/60 px-2.5 py-1 text-[10px] font-semibold backdrop-blur-sm ${
              course.visibility === 'shared'
                ? 'bg-emerald-50/90 text-emerald-700'
                : 'bg-white/80 text-zinc-600'
            }`}
          >
            {course.visibility === 'shared' ? <Globe2 size={11} /> : <LockKeyhole size={11} />}
            {course.visibility === 'shared' ? '共享' : '私有'}
          </span>
          {course.source === 'sample' ? (
            <span
              className="rounded-full border border-white/60 bg-amber-50/90 px-2.5 py-1 text-[10px] font-semibold text-amber-800 backdrop-blur-sm"
              title="示例课只有骨架内容，用于体验生成与学习流程"
            >
              示例
            </span>
          ) : null}
        </div>
        {user ? (
          <button
            type="button"
            onClick={() => toggleFavorite(course.id)}
            className={`absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/60 backdrop-blur-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${course.favorite ? 'bg-zinc-950 text-white' : 'bg-white/80 text-zinc-500 hover:text-zinc-950'}`}
            aria-label={course.favorite ? `取消收藏${course.title}` : `收藏${course.title}`}
            aria-pressed={course.favorite}
          >
            <Heart size={16} fill={course.favorite ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <Link
            to="/auth"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/60 bg-white/80 text-zinc-500 backdrop-blur-sm"
            aria-label={`登录后收藏${course.title}`}
          >
            <Heart size={16} />
          </Link>
        )}
      </div>

      <div className="flex flex-col p-5">
        <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
          <span>{course.difficulty}</span>
          <span>·</span>
          <span>{course.lessons.length} 节课</span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <Clock3 size={12} />
            {getCourseDuration(course)} 分钟
          </span>
        </div>
        <Link
          to={`/learn/${course.id}/${nextLesson.id}`}
          className="mt-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        >
          <h3 className="text-[17px] font-bold tracking-tight text-zinc-900 transition-colors group-hover:text-violet-700">
            {course.title}
          </h3>
        </Link>
        <p
          className={`mt-2 text-[13px] leading-6 text-zinc-500 ${isList ? 'line-clamp-2' : 'line-clamp-2 min-h-12'}`}
        >
          {course.description}
        </p>

        {user ? (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-medium text-zinc-500">
                {progress === 100
                  ? '已完成课程'
                  : progress > 0
                    ? `已学习 ${progress}%`
                    : '尚未开始'}
              </span>
              <span className="font-semibold text-zinc-700">
                {course.completedLessonIds.length}/{course.lessons.length}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
              <div
                className="h-full rounded-full bg-violet-600 transition-[width] duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="mt-5 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
            <Globe2 size={13} />
            可匿名学习，不保存个人进度
          </p>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
          <div className="flex items-center gap-1">
            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => toggleCourseVisibility(course.id)}
                  className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    course.visibility === 'shared'
                      ? 'text-emerald-600 hover:bg-emerald-50'
                      : 'text-violet-600 hover:bg-violet-50'
                  }`}
                  aria-label={
                    course.visibility === 'shared'
                      ? `取消共享${course.title}`
                      : `共享${course.title}`
                  }
                  title={course.visibility === 'shared' ? '设为私有' : '共享给所有学习者'}
                >
                  <Share2 size={14} />
                  <span className="hidden xl:inline">
                    {course.visibility === 'shared' ? '取消共享' : '共享'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(course)}
                  className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  aria-label={`编辑${course.title}`}
                >
                  <Pencil size={14} />
                  <span className="hidden xl:inline">编辑</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(course)}
                  className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  aria-label={`删除${course.title}`}
                >
                  <Trash2 size={14} />
                  <span className="hidden xl:inline">删除</span>
                </button>
              </>
            )}
            {!isOwner && course.ownerName && (
              <span className="text-[11px] text-zinc-400">由 {course.ownerName} 共享</span>
            )}
            {!isOwner && !course.ownerName && (
              <span className="text-[11px] text-zinc-400">公开学习内容</span>
            )}
          </div>
          <Link
            to={`/learn/${course.id}/${nextLesson.id}`}
            className="flex h-9 items-center gap-1 rounded-lg bg-zinc-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
          >
            {progress > 0 && progress < 100
              ? '继续学习'
              : progress === 100
                ? '重新回顾'
                : '开始学习'}
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
