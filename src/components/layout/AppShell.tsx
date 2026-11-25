import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import {
  BookOpen,
  Database,
  Home,
  Layers3,
  LogOut,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  UserRound,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';

const navigation = [
  { to: '/', label: '学习首页', icon: Home },
  { to: '/library', label: '内容库', icon: Layers3 },
  { to: '/progress', label: '学习统计', icon: TrendingUp },
  { to: '/review', label: '今日复习', icon: RotateCcw },
];

const storageLabels = {
  connecting: '正在连接 MySQL',
  online: 'MySQL 已连接',
  offline: 'MySQL 连接失败',
};

const storageColors = {
  connecting: 'bg-amber-400',
  online: 'bg-emerald-500',
  offline: 'bg-rose-500',
};

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { storageStatus, storageError, notify } = useLearning();
  const isLearning = location.pathname.startsWith('/learn/');
  const storageTitle = storageError || '课程、学习进度与笔记保存在独立 MySQL 数据库中';
  const createPath = user ? '/?create=1' : '/auth?from=%2F%3Fcreate%3D1';
  const authPath = `/auth?from=${encodeURIComponent(location.pathname + location.search)}`;

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/');
    } catch {
      notify('退出登录失败，请检查网络连接');
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f4] text-zinc-950">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] flex-col border-r border-zinc-200/80 bg-[#fbfcf9] px-5 py-6 lg:flex">
        <Link to="/" className="mb-10 flex items-center gap-3 px-2" aria-label="知序学习首页">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
            <BookOpen size={20} strokeWidth={1.8} />
            <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#fbfcf9] bg-lime-400" />
          </span>
          <span>
            <span className="block text-lg font-bold tracking-[0.16em]">知序</span>
            <span className="block text-[9px] font-semibold uppercase tracking-[0.28em] text-zinc-400">
              Zhixu Learn
            </span>
          </span>
        </Link>

        <Link
          to={createPath}
          className="mb-7 flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-950 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
        >
          <Plus size={17} />
          创建新课程
        </Link>

        <nav className="space-y-1" aria-label="主导航">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            学习空间
          </p>
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  isActive
                    ? 'bg-violet-100/70 text-violet-800'
                    : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950'
                }`
              }
            >
              <Icon size={18} strokeWidth={1.8} />
              {label}
            </NavLink>
          ))}
        </nav>

        {user ? (
          <div className="mt-auto flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-sm font-bold text-violet-700">
              {user.displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-zinc-800">
                {user.displayName}
              </span>
              <span className="block truncate text-[10px] text-zinc-400">{user.email}</span>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              aria-label="退出登录"
              title="退出登录"
            >
              <LogOut size={15} />
            </button>
          </div>
        ) : (
          <Link
            to={authPath}
            className="mt-auto flex h-12 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100"
          >
            <UserRound size={16} />
            登录 / 注册，创建私有课程
          </Link>
        )}

        <div className="mt-3 rounded-2xl border border-violet-100 bg-violet-50/70 p-4">
          <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
            <Sparkles size={16} />
          </div>
          <p className="text-sm font-semibold text-zinc-800">让知识自然生长</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            输入一个好奇心，获得一条完整的学习路径。
          </p>
        </div>
        <div
          className="mt-5 flex items-center gap-2 px-2 text-[10px] text-zinc-500"
          title={storageTitle}
          role="status"
        >
          <Database size={12} aria-hidden="true" />
          <span className={`h-1.5 w-1.5 rounded-full ${storageColors[storageStatus]}`} />
          {storageLabels[storageStatus]}
        </div>
      </aside>

      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-[#fbfcf9]/95 px-5 backdrop-blur lg:hidden">
        <Link to="/" className="flex items-center gap-2.5" aria-label="知序学习首页">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-white">
            <BookOpen size={18} />
          </span>
          <span className="font-bold tracking-[0.16em]">知序</span>
        </Link>
        <div className="flex items-center gap-2">
          <span
            className="flex items-center gap-1.5 text-[10px] font-medium text-zinc-500"
            title={storageTitle}
            aria-label={storageLabels[storageStatus]}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${storageColors[storageStatus]}`} />
            <span className="hidden sm:inline">MySQL</span>
          </span>
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500"
              aria-label={`退出${user.displayName}的账号`}
              title={user.displayName}
            >
              <LogOut size={15} />
            </button>
          ) : (
            <Link
              to={authPath}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 text-zinc-600"
              aria-label="登录或注册"
            >
              <UserRound size={16} />
            </Link>
          )}
          <Link
            to={createPath}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-zinc-950 px-3 text-xs font-semibold text-white"
          >
            <Plus size={15} />
            创建
          </Link>
        </div>
      </header>

      <main className={`min-h-screen pb-24 lg:pb-0 lg:pl-[236px] ${isLearning ? 'bg-white' : ''}`}>
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex h-[72px] items-start justify-around border-t border-zinc-200 bg-[#fbfcf9]/95 px-3 pt-2 backdrop-blur lg:hidden"
        aria-label="移动端导航"
      >
        {navigation.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex min-w-[72px] flex-col items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-medium ${
                isActive ? 'text-violet-700' : 'text-zinc-400'
              }`
            }
          >
            <Icon size={21} strokeWidth={1.8} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
