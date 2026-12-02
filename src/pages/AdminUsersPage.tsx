import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Clock3, LoaderCircle, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { adminApi } from '@/lib/learningApi';
import type { UserActivity, UserActivityOverview } from '@/types/learning';

function relativeTime(value: string | null) {
  if (!value) return '—';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '—';
  const diff = Date.now() - time;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(value).toLocaleDateString('zh-CN');
}

function absoluteTime(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('zh-CN', { hour12: false });
}

const summaryCards = [
  { key: 'totalUsers', label: '注册用户', icon: Users, tone: 'text-violet-600' },
  { key: 'onlineSessions', label: '在线会话', icon: Activity, tone: 'text-emerald-600' },
  { key: 'activeUsers7d', label: '近 7 天活跃', icon: Clock3, tone: 'text-amber-600' },
  { key: 'loginsToday', label: '今日登录', icon: Activity, tone: 'text-sky-600' },
] as const;

function StatusBadge({ user }: { user: UserActivity }) {
  if (user.activeSessions > 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-100">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        在线
      </span>
    );
  }
  if (user.lastActiveAt) {
    return (
      <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-500">
        离线
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-400">
      未登录
    </span>
  );
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const [data, setData] = useState<UserActivityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    adminApi
      .users()
      .then(setData)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : '读取失败，请稍后重试')
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    adminApi
      .users()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : '读取失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <h1 className="text-2xl font-bold">登录后查看用户统计</h1>
        <Link
          to="/auth?from=%2Fadmin%2Fusers"
          className="mt-6 inline-flex h-11 items-center rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white"
        >
          去登录
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Admin</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            用户统计
          </h1>
          <p className="mt-1.5 text-xs text-zinc-500 sm:text-sm">
            所有账号的注册时间、最近登录与在线状态。
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-600 hover:border-violet-300 hover:text-violet-700 disabled:opacity-60"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">刷新</span>
        </button>
      </header>

      {error ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map(({ key, label, icon: Icon, tone }) => (
          <div key={key} className="rounded-2xl border border-zinc-200 bg-white p-3.5 sm:p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-zinc-500">{label}</p>
              <Icon size={14} className={tone} />
            </div>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-zinc-900">
              {data ? data.summary[key] : '—'}
            </p>
          </div>
        ))}
      </div>

      {loading && !data ? (
        <div className="mt-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <LoaderCircle size={14} className="animate-spin" />
          正在读取
        </div>
      ) : null}

      {data ? (
        <>
          <div className="mt-5 space-y-2.5 lg:hidden">
            {data.users.map((item) => (
              <div key={item.id} className="rounded-2xl border border-zinc-200 bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-xs font-bold text-violet-700">
                      {item.displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-zinc-800">
                        {item.displayName}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">{item.email}</p>
                    </div>
                  </div>
                  <StatusBadge user={item} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div>
                    <dt className="text-zinc-400">最近登录</dt>
                    <dd
                      className="font-medium text-zinc-700"
                      title={absoluteTime(item.lastLoginAt)}
                    >
                      {relativeTime(item.lastLoginAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-400">最近活跃</dt>
                    <dd
                      className="font-medium text-zinc-700"
                      title={absoluteTime(item.lastActiveAt)}
                    >
                      {relativeTime(item.lastActiveAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-400">课程 / 事件</dt>
                    <dd className="font-medium text-zinc-700">
                      {item.courseCount} / {item.eventCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-400">注册</dt>
                    <dd className="font-medium text-zinc-700">{relativeTime(item.createdAt)}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>

          <div className="mt-5 hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 text-[11px] uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">用户</th>
                  <th className="px-4 py-3 font-semibold">状态</th>
                  <th className="px-4 py-3 font-semibold">最近登录</th>
                  <th className="px-4 py-3 font-semibold">最近活跃</th>
                  <th className="px-4 py-3 font-semibold">会话</th>
                  <th className="px-4 py-3 font-semibold">课程</th>
                  <th className="px-4 py-3 font-semibold">事件</th>
                  <th className="px-4 py-3 font-semibold">注册</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.users.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-[11px] font-bold text-violet-700">
                          {item.displayName.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-800">{item.displayName}</p>
                          <p className="truncate text-[11px] text-zinc-400">{item.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge user={item} />
                    </td>
                    <td className="px-4 py-3 text-zinc-600" title={absoluteTime(item.lastLoginAt)}>
                      {relativeTime(item.lastLoginAt)}
                    </td>
                    <td className="px-4 py-3 text-zinc-600" title={absoluteTime(item.lastActiveAt)}>
                      {relativeTime(item.lastActiveAt)}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{item.activeSessions}</td>
                    <td className="px-4 py-3 text-zinc-600">{item.courseCount}</td>
                    <td className="px-4 py-3 text-zinc-600">{item.eventCount}</td>
                    <td className="px-4 py-3 text-zinc-500">{relativeTime(item.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  );
}
