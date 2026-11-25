import { useMemo, useState } from 'react';
import { Grid2X2, List, Plus, Search, SearchX, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourseCard } from '@/components/learning/CourseCard';
import { CourseEditorModal } from '@/components/learning/CourseEditorModal';
import { DeleteCourseModal } from '@/components/learning/DeleteCourseModal';
import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import { getCourseProgress } from '@/lib/learning';
import type { Course } from '@/types/learning';

type StatusFilter = 'all' | 'mine' | 'learning' | 'completed' | 'favorite';

const statusTabs: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: '全部内容' },
  { value: 'mine', label: '我的课程' },
  { value: 'learning', label: '学习中' },
  { value: 'completed', label: '已完成' },
  { value: 'favorite', label: '我的收藏' },
];

export function LibraryPage() {
  const { courses } = useLearning();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('全部类别');
  const [sort, setSort] = useState('recent');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null);
  const categories = useMemo(
    () => ['全部类别', ...new Set(courses.map((course) => course.category))],
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return courses
      .filter((course) => {
        if (category !== '全部类别' && course.category !== category) return false;
        if (
          normalizedQuery &&
          !`${course.title}${course.description}${course.category}`
            .toLowerCase()
            .includes(normalizedQuery)
        )
          return false;
        if (status === 'mine' && course.ownerId !== user?.id) return false;
        const progress = getCourseProgress(course);
        if (status === 'learning' && !(progress > 0 && progress < 100)) return false;
        if (status === 'completed' && progress !== 100) return false;
        if (status === 'favorite' && !course.favorite) return false;
        return true;
      })
      .sort((a, b) => {
        if (sort === 'name') return a.title.localeCompare(b.title, 'zh-CN');
        if (sort === 'progress') return getCourseProgress(b) - getCourseProgress(a);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [courses, query, status, category, sort, user?.id]);

  const resetFilters = () => {
    setQuery('');
    setStatus('all');
    setCategory('全部类别');
  };

  return (
    <div className="mx-auto max-w-[1380px] px-5 pb-16 pt-9 sm:px-8 lg:px-10 lg:pt-11 xl:px-12">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
            Your knowledge collection
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.04em] text-zinc-950">学习内容库</h1>
          <p className="mt-3 text-sm text-zinc-500">
            {user
              ? '管理自己的私有课程，也能从共享内容继续出发。'
              : '无需登录即可学习共享课程，登录后可创建与管理私有课程。'}
          </p>
        </div>
        <Link
          to={user ? '/?create=1' : '/auth?from=%2F%3Fcreate%3D1'}
          className="flex h-11 w-fit items-center gap-2 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white transition-colors hover:bg-violet-700"
        >
          <Plus size={16} />
          {user ? '创建新课程' : '登录后创建课程'}
        </Link>
      </header>

      {!user && (
        <section className="mt-7 flex flex-col gap-3 rounded-2xl border border-violet-100 bg-violet-50/60 px-5 py-4 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p className="leading-5 text-zinc-600">
            <span className="font-semibold text-violet-800">当前为共享内容浏览模式。</span>{' '}
            你可以完整阅读和参与测验，登录后才会保存个人学习记录。
          </p>
          <Link to="/auth" className="shrink-0 font-semibold text-violet-700 hover:text-violet-900">
            登录 / 注册
          </Link>
        </section>
      )}

      <div
        className="mt-9 flex gap-6 overflow-x-auto border-b border-zinc-200"
        role="tablist"
        aria-label="学习状态筛选"
      >
        {statusTabs
          .filter((tab) => user || tab.value === 'all')
          .map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={status === tab.value}
              onClick={() => setStatus(tab.value)}
              className={`relative whitespace-nowrap pb-3 text-sm font-medium transition-colors after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:rounded-full ${status === tab.value ? 'text-zinc-950 after:bg-violet-600' : 'text-zinc-400 after:bg-transparent hover:text-zinc-700'}`}
            >
              {tab.label}
            </button>
          ))}
      </div>

      <section
        className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between"
        aria-label="内容筛选与视图"
      >
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <label className="relative flex-1 sm:max-w-sm">
            <span className="sr-only">搜索课程</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-3.5 text-zinc-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索主题、类别或关键词"
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-sm outline-none placeholder:text-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </label>
          <div className="flex gap-3">
            <label className="relative flex-1 sm:flex-none">
              <span className="sr-only">按类别筛选</span>
              <SlidersHorizontal
                size={14}
                className="pointer-events-none absolute left-3 top-3.5 text-zinc-400"
              />
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="h-11 w-full cursor-pointer appearance-none rounded-xl border border-zinc-200 bg-white pl-9 pr-8 text-xs font-medium text-zinc-600 outline-none focus:border-violet-400 sm:w-auto"
              >
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">课程排序</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="h-11 cursor-pointer rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 outline-none focus:border-violet-400"
              >
                <option value="recent">最近更新</option>
                <option value="progress">学习进度</option>
                <option value="name">课程名称</option>
              </select>
            </label>
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 xl:justify-end">
          <p className="text-xs text-zinc-400">
            共 <span className="font-semibold text-zinc-700">{filteredCourses.length}</span> 门课程
          </p>
          <div
            className="flex rounded-xl border border-zinc-200 bg-white p-1"
            aria-label="课程展示方式"
          >
            <button
              type="button"
              onClick={() => setView('grid')}
              className={`flex h-8 w-9 items-center justify-center rounded-lg ${view === 'grid' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-400 hover:text-zinc-700'}`}
              aria-label="网格视图"
              aria-pressed={view === 'grid'}
            >
              <Grid2X2 size={15} />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              className={`flex h-8 w-9 items-center justify-center rounded-lg ${view === 'list' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-400 hover:text-zinc-700'}`}
              aria-label="列表视图"
              aria-pressed={view === 'list'}
            >
              <List size={16} />
            </button>
          </div>
        </div>
      </section>

      {filteredCourses.length > 0 ? (
        <div
          className={`mt-7 ${view === 'grid' ? 'grid gap-5 md:grid-cols-2 xl:grid-cols-3' : 'space-y-4'}`}
        >
          {filteredCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              view={view}
              onEdit={setEditingCourse}
              onDelete={setDeletingCourse}
            />
          ))}
        </div>
      ) : (
        <div className="mt-7 rounded-[24px] border border-dashed border-zinc-300 bg-white/60 px-6 py-20 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
            <SearchX size={25} />
          </span>
          <h2 className="mt-5 text-lg font-bold">暂时没有找到匹配的课程</h2>
          <p className="mt-2 text-sm text-zinc-400">换一个关键词，或者清除当前筛选条件。</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-6 h-10 rounded-xl border border-zinc-200 bg-white px-5 text-xs font-semibold text-zinc-700 hover:border-violet-300 hover:text-violet-700"
          >
            清除筛选
          </button>
        </div>
      )}

      {editingCourse && (
        <CourseEditorModal course={editingCourse} onClose={() => setEditingCourse(null)} />
      )}
      {deletingCourse && (
        <DeleteCourseModal course={deletingCourse} onClose={() => setDeletingCourse(null)} />
      )}
    </div>
  );
}
