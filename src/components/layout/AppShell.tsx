import { useAuth } from '@/context/AuthContext';
import { useLearning } from '@/context/LearningContext';
import {
  BookOpen,
  Database,
  HelpCircle,
  Home,
  Layers3,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { HelpModal } from './HelpModal';

const navigation = [
  { to: '/', label: '学习首页', icon: Home },
  { to: '/library', label: '内容库', icon: Layers3 },
  { to: '/progress', label: '学习统计', icon: TrendingUp },
  { to: '/review', label: '今日复习', icon: RotateCcw },
];

const adminNavigation = { to: '/admin/users', label: '用户统计', icon: Users };

const storageLabels = {
  connecting: '正在连接数据库',
  online: '数据库已连接',
  offline: '数据库连接失败',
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
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.localStorage.getItem('zhixu:sidebar-collapsed') === '1'
  );
  const [helpOpen, setHelpOpen] = useState(false);

  const toggleSidebar = () => {
    setCollapsed((current) => {
      window.localStorage.setItem('zhixu:sidebar-collapsed', current ? '0' : '1');
      return !current;
    });
  };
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
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-zinc-200/80 bg-[#fbfcf9] py-6 lg:flex ${
          collapsed ? 'w-[76px] px-3' : 'w-[236px] px-5'
        }`}
      >
        <div
          className={`mb-8 flex items-center ${collapsed ? 'justify-center' : 'justify-between px-2'}`}
        >
          <Link to="/" className="flex items-center gap-3" aria-label="知序学习首页">
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
              <BookOpen size={20} strokeWidth={1.8} />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#fbfcf9] bg-lime-400" />
            </span>
            {!collapsed && (
              <span>
                <span className="block text-lg font-bold tracking-[0.16em]">知序</span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.28em] text-zinc-400">
                  Zhixu Learn
                </span>
              </span>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="收起侧边栏"
              title="收起侧边栏"
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            className="mx-auto mb-4 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="展开侧边栏"
            title="展开侧边栏"
          >
            <PanelLeftOpen size={16} />
          </button>
        )}

        <Link
          to={createPath}
          aria-label="创建新课程"
          title="创建新课程"
          className={`mb-7 flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-950 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 ${
            collapsed ? 'w-11 self-center' : ''
          }`}
        >
          <Plus size={17} />
          {!collapsed && '创建新课程'}
        </Link>

        <nav className="space-y-1" aria-label="主导航">
          {!collapsed && (
            <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              学习空间
            </p>
          )}
          {[...navigation, ...(user?.isAdmin ? [adminNavigation] : [])].map(
            ({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                title={label}
                aria-label={label}
                className={({ isActive }) =>
                  `flex h-11 items-center rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    collapsed ? 'justify-center' : 'gap-3 px-3'
                  } ${
                    isActive
                      ? 'bg-violet-100/70 text-violet-800'
                      : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950'
                  }`
                }
              >
                <Icon size={18} strokeWidth={1.8} />
                {!collapsed && label}
              </NavLink>
            )
          )}
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title="帮助"
            aria-label="帮助"
            className={`flex h-11 w-full items-center rounded-xl text-sm font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
              collapsed ? 'justify-center' : 'gap-3 px-3'
            }`}
          >
            <HelpCircle size={18} strokeWidth={1.8} />
            {!collapsed && '帮助'}
          </button>
        </nav>

        {user ? (
          <div
            className={`mt-auto rounded-2xl border border-zinc-200 bg-white ${collapsed ? 'p-2' : 'p-3'}`}
          >
            <Link
              to="/account"
              title="我的账号"
              aria-label="我的账号"
              className={`flex items-center gap-3 rounded-xl hover:bg-zinc-50 ${collapsed ? 'justify-center' : ''}`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-sm font-bold text-violet-700">
                {user.displayName.slice(0, 1).toUpperCase()}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-zinc-800">
                    {user.displayName}
                  </span>
                  <span className="block truncate text-[10px] text-zinc-400">{user.email}</span>
                </span>
              )}
            </Link>
            {!collapsed && (
              <div className="mt-2 flex gap-2">
                <Link
                  to="/account"
                  className="flex h-8 flex-1 items-center justify-center rounded-lg border border-zinc-200 text-[11px] font-semibold text-zinc-600 hover:border-violet-300 hover:text-violet-700"
                >
                  我的账号
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                  aria-label="退出登录"
                  title="退出登录"
                >
                  <LogOut size={15} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            to={authPath}
            title="登录 / 注册"
            aria-label="登录 / 注册"
            className={`mt-auto flex h-12 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100 ${
              collapsed ? '' : 'gap-2'
            }`}
          >
            <UserRound size={16} />
            {!collapsed && '登录 / 注册，创建私有课程'}
          </Link>
        )}

        {!collapsed && (
          <div className="mt-3 rounded-2xl border border-violet-100 bg-violet-50/70 p-4">
            <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
              <Sparkles size={16} />
            </div>
            <p className="text-sm font-semibold text-zinc-800">让知识自然生长</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              输入一个好奇心，获得一条完整的学习路径。
            </p>
          </div>
        )}
        <div
          className={`mt-4 flex items-center gap-2 text-[10px] text-zinc-500 ${collapsed ? 'justify-center' : 'px-2'}`}
          title={storageTitle}
          role="status"
        >
          <Database size={12} aria-hidden="true" />
          <span className={`h-1.5 w-1.5 rounded-full ${storageColors[storageStatus]}`} />
          {!collapsed && storageLabels[storageStatus]}
        </div>
      </aside>

      {helpOpen ? <HelpModal onClose={() => setHelpOpen(false)} /> : null}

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
            <Link
              to="/account"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-violet-50 text-xs font-bold text-violet-700"
              aria-label="我的账号"
              title={user.displayName}
            >
              {user.displayName.slice(0, 1).toUpperCase()}
            </Link>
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

      <main
        className={`min-h-screen pb-24 lg:pb-0 ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[236px]'} ${isLearning ? 'bg-white' : ''}`}
      >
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
