import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { authApi, aiApi } from '@/lib/learningApi';
import type { ModelConfig } from '@/types/learning';
import { ModelSettingsModal } from '@/components/learning/ModelSettingsModal';

const inputClass =
  'h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm text-zinc-800 outline-none placeholder:text-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100';

export function AccountPage() {
  const { user, applyUser, logout } = useAuth();
  // 用 draft 记录输入，用户切换时自动回落到账号里的昵称，不用 effect 同步
  const [draft, setDraft] = useState<{ id: string; name: string }>({
    id: user?.id ?? '',
    name: user?.displayName ?? '',
  });
  const displayName = draft.id === user?.id ? draft.name : (user?.displayName ?? '');
  const setDisplayName = (name: string) => setDraft({ id: user?.id ?? '', name });
  const [profileState, setProfileState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [profileError, setProfileError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordState, setPasswordState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [passwordError, setPasswordError] = useState('');

  const [modelConfig, setModelConfig] = useState<ModelConfig | null>(null);
  const [modelSettingsOpen, setModelSettingsOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    aiApi
      .getConfig()
      .then((config) => {
        if (!cancelled) setModelConfig(config);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="text-2xl font-bold">登录后维护你的账号</h1>
        <p className="mt-2 text-sm text-zinc-500">昵称、密码与大模型配置都保存在你的账号下。</p>
        <Link
          to="/auth?from=%2Faccount"
          className="mt-6 inline-flex h-11 items-center rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white"
        >
          去登录
        </Link>
      </div>
    );
  }

  const saveProfile = async () => {
    const name = displayName.trim();
    if (!name || name.length > 50) {
      setProfileError('昵称长度需要为 1–50 个字符');
      return;
    }
    setProfileState('saving');
    setProfileError('');
    try {
      const updated = await authApi.updateProfile({ displayName: name });
      applyUser(updated);
      setProfileState('saved');
      window.setTimeout(() => setProfileState('idle'), 2000);
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : '保存失败，请稍后重试');
      setProfileState('idle');
    }
  };

  const changePassword = async () => {
    setPasswordError('');
    if (!currentPassword) {
      setPasswordError('请输入当前密码');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('新密码至少 8 个字符');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('两次输入的新密码不一致');
      return;
    }
    setPasswordState('saving');
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordState('saved');
      window.setTimeout(() => setPasswordState('idle'), 2000);
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : '修改失败，请稍后重试');
      setPasswordState('idle');
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <header className="mb-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">Account</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950">我的账号</h1>
        <p className="mt-2 text-sm text-zinc-500">昵称、密码与模型配置都在这里维护。</p>
      </header>

      <section className="rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <UserRound size={16} className="text-violet-600" />
          基本信息
        </div>
        <div className="mt-4 flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-xl font-bold text-violet-700">
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-zinc-800">{user.displayName}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
              <Mail size={12} />
              {user.email}
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-600">昵称</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={50}
              className={inputClass}
              aria-label="昵称"
            />
          </label>
          <button
            type="button"
            onClick={() => void saveProfile()}
            disabled={profileState === 'saving'}
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
          >
            {profileState === 'saving' ? <LoaderCircle size={15} className="animate-spin" /> : null}
            {profileState === 'saved' ? '已保存' : '保存昵称'}
          </button>
        </div>
        {profileError ? <p className="mt-2 text-xs text-rose-600">{profileError}</p> : null}
      </section>

      <section className="mt-5 rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <ShieldCheck size={16} className="text-violet-600" />
          修改密码
        </div>
        <p className="mt-1.5 text-xs leading-5 text-zinc-400">
          修改后当前设备保持登录，其他设备需要重新登录。
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-600">当前密码</span>
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-600">新密码</span>
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-zinc-600">确认新密码</span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </label>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void changePassword()}
            disabled={passwordState === 'saving'}
            className="flex h-11 items-center gap-1.5 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
          >
            {passwordState === 'saving' ? (
              <LoaderCircle size={15} className="animate-spin" />
            ) : null}
            {passwordState === 'saved' ? '已修改' : '修改密码'}
          </button>
          {passwordError ? <p className="text-xs text-rose-600">{passwordError}</p> : null}
        </div>
      </section>

      <section className="mt-5 rounded-[22px] border border-zinc-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-800">
          <KeyRound size={16} className="text-violet-600" />
          大模型配置
        </div>
        <p className="mt-1.5 text-xs leading-5 text-zinc-400">
          用于生成课程；密钥加密保存在服务端，仅你本人可用。
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-zinc-50 px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-zinc-800">
              {modelConfig ? modelConfig.model : '尚未配置'}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-zinc-400">
              {modelConfig ? modelConfig.baseUrl : '配置后才能生成课程'}
            </p>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              modelConfig?.hasApiKey
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100'
                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-100'
            }`}
          >
            {modelConfig?.hasApiKey ? '密钥已保存' : '未配置密钥'}
          </span>
          <button
            type="button"
            onClick={() => setModelSettingsOpen(true)}
            className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-600 hover:border-violet-300 hover:text-violet-700"
          >
            {modelConfig ? '修改配置' : '配置模型'}
          </button>
        </div>
      </section>

      {user.isAdmin ? (
        <section className="mt-5 flex items-center justify-between gap-3 rounded-[22px] border border-zinc-200 bg-white p-5">
          <div>
            <p className="text-sm font-semibold text-zinc-800">用户统计</p>
            <p className="mt-1 text-xs text-zinc-400">查看所有账号的注册、登录与在线状态。</p>
          </div>
          <Link
            to="/admin/users"
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-4 text-xs font-semibold text-violet-700 hover:bg-violet-100"
          >
            <Users size={14} />
            查看
          </Link>
        </section>
      ) : null}

      <section className="mt-5 flex items-center justify-between rounded-[22px] border border-zinc-200 bg-white p-5">
        <div>
          <p className="text-sm font-semibold text-zinc-800">退出登录</p>
          <p className="mt-1 text-xs text-zinc-400">本机登录状态会被清除。</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 px-4 text-xs font-semibold text-zinc-600 hover:border-rose-200 hover:text-rose-600"
        >
          <LogOut size={14} />
          退出
        </button>
      </section>

      {modelSettingsOpen ? (
        <ModelSettingsModal
          onClose={() => setModelSettingsOpen(false)}
          onSaved={(config) => {
            setModelConfig(config);
            setModelSettingsOpen(false);
          }}
        />
      ) : null}

      {profileState === 'saved' || passwordState === 'saved' ? (
        <p className="mt-4 flex items-center gap-1.5 text-xs text-emerald-700">
          <CheckCircle2 size={13} />
          已保存
        </p>
      ) : null}
    </div>
  );
}
