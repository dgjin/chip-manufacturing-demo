import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, BookOpen, Globe2, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

export function AuthPage() {
  const { user, login, register } = useAuth();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const requestedReturn = searchParams.get('from') || '/';
  const returnTo =
    requestedReturn.startsWith('/') && !requestedReturn.startsWith('//') ? requestedReturn : '/';

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  if (user) return <Navigate to={returnTo} replace />;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      if (mode === 'register') await register(displayName, email, password);
      else await login(email, password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作未完成，请稍后重试');
      setPending(false);
    }
  };

  return (
    <div className="mx-auto grid min-h-[calc(100vh-64px)] max-w-[1120px] items-center gap-10 px-5 py-10 sm:px-8 lg:min-h-screen lg:grid-cols-[1fr_440px] lg:px-10">
      <section className="max-w-xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-600">
          Your private learning space
        </p>
        <h1 className="mt-4 text-4xl font-bold leading-tight tracking-[-0.04em] text-zinc-950 sm:text-5xl">
          让每一份好奇心，
          <br />
          都有自己的空间。
        </h1>
        <p className="mt-5 max-w-lg text-sm leading-7 text-zinc-500">
          登录后创建和管理私有课程，也可以一键分享给其他学习者。课程进度、收藏与笔记仅属于你的账号。
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {[
            { icon: LockKeyhole, title: '默认私有', text: '新课程仅自己可见' },
            { icon: Globe2, title: '自主共享', text: '随时可以分享或收回' },
            { icon: BookOpen, title: '匿名学习', text: '共享课程无需注册' },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-zinc-200 bg-white p-4">
              <Icon size={18} className="text-violet-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">{title}</p>
              <p className="mt-1 text-[11px] leading-5 text-zinc-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-[26px] border border-zinc-200 bg-white shadow-[0_20px_60px_rgba(35,35,25,0.07)]">
        <div
          className="grid grid-cols-2 border-b border-zinc-100 bg-zinc-50/70 p-2"
          role="tablist"
          aria-label="账户操作"
        >
          {(['login', 'register'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              onClick={() => {
                setMode(item);
                setError('');
              }}
              className={`h-11 rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                mode === item
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-700'
              }`}
            >
              {item === 'login' ? '登录' : '注册账号'}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-8">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              {mode === 'login' ? '欢迎回来' : '创建学习账号'}
            </h2>
            <p className="mt-2 text-xs leading-5 text-zinc-400">
              {mode === 'login' ? '继续你的课程与学习进度。' : '注册后即可制作自己的私有课程。'}
            </p>
          </div>

          {error && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 outline-none focus:ring-2 focus:ring-red-300"
            >
              {error}
            </p>
          )}

          {mode === 'register' && (
            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-zinc-600">昵称</span>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="name"
                maxLength={50}
                required
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                placeholder="其他学习者看到的名称"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-2 block text-xs font-semibold text-zinc-600">邮箱</span>
            <span className="relative block">
              <Mail
                size={16}
                className="pointer-events-none absolute left-4 top-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white pl-11 pr-4 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                placeholder="name@example.com"
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-600">
              密码
              <span className="font-normal text-zinc-400">至少 8 个字符</span>
            </span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={8}
              maxLength={128}
              required
              className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              placeholder="支持密码管理器与粘贴"
            />
          </label>

          <button
            type="submit"
            disabled={pending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 text-sm font-semibold text-white transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? (
              <LoaderCircle size={17} className="animate-spin" />
            ) : (
              <ArrowRight size={17} />
            )}
            {pending ? '请稍候…' : mode === 'login' ? '登录并继续' : '注册并创建学习空间'}
          </button>

          <p className="text-center text-xs text-zinc-400">
            只想先看看？{' '}
            <Link to="/library" className="font-semibold text-violet-700 hover:text-violet-900">
              匿名浏览共享课程
            </Link>
          </p>
        </form>
      </section>
    </div>
  );
}
