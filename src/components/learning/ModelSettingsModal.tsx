import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, KeyRound, LoaderCircle, PlugZap } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { aiApi } from '@/lib/learningApi';
import type { ModelConfig } from '@/types/learning';

interface ModelSettingsModalProps {
  onClose: () => void;
  onSaved: (config: ModelConfig) => void;
}

export function ModelSettingsModal({ onClose, onSaved }: ModelSettingsModalProps) {
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com/v1');
  const [model, setModel] = useState('deepseek-chat');
  const [apiKey, setApiKey] = useState('');
  const [savedConfig, setSavedConfig] = useState<ModelConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<'save' | 'test' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let cancelled = false;
    aiApi
      .getConfig()
      .then((config) => {
        if (cancelled) return;
        setSavedConfig(config);
        if (config) {
          setBaseUrl(config.baseUrl);
          setModel(config.model);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : '模型配置读取失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const save = async (shouldTest: boolean) => {
    setError('');
    setSuccess('');
    if (!baseUrl.trim() || !model.trim() || (!savedConfig?.hasApiKey && !apiKey.trim())) {
      setError('请完整填写接口地址、模型名称和 API Key');
      return;
    }
    setPending(shouldTest ? 'test' : 'save');
    try {
      const config = await aiApi.saveConfig({ baseUrl, model, apiKey: apiKey || undefined });
      setSavedConfig(config);
      setApiKey('');
      onSaved(config);
      if (shouldTest) {
        await aiApi.testConfig();
        setSuccess(`连接成功，${config.model} 可用于生成课程`);
      } else {
        setSuccess('模型配置已安全保存');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '模型配置保存失败');
    } finally {
      setPending(null);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void save(false);
  };

  return (
    <Modal
      title="配置我的大模型"
      description="默认使用 DeepSeek，也支持其他 OpenAI 兼容接口；配置仅属于你的账号。"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-7">
        {loading ? (
          <div className="flex h-48 items-center justify-center text-sm text-zinc-400">
            <LoaderCircle size={18} className="mr-2 animate-spin" />
            正在读取模型配置
          </div>
        ) : (
          <>
            <div className="flex gap-3 rounded-2xl bg-violet-50 p-4 text-xs leading-5 text-violet-900">
              <KeyRound size={18} className="mt-0.5 shrink-0 text-violet-600" aria-hidden="true" />
              <p>API Key 加密存储在服务端，仅用于请求你的模型接口，保存后不会回显。</p>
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
            {success && (
              <p className="flex items-center gap-2 rounded-xl border border-lime-200 bg-lime-50 px-4 py-3 text-sm text-lime-900">
                <CheckCircle2 size={17} className="shrink-0" aria-hidden="true" />
                {success}
              </p>
            )}

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-zinc-600">接口地址</span>
              <input
                type="url"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                required
                maxLength={500}
                placeholder="https://api.deepseek.com/v1"
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 font-mono text-xs outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              <span className="mt-1.5 block text-[11px] leading-5 text-zinc-400">
                填写到版本路径即可，系统将请求 /chat/completions。
              </span>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold text-zinc-600">模型名称</span>
              <input
                value={model}
                onChange={(event) => setModel(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                required
                maxLength={200}
                placeholder="例如：deepseek-chat"
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 font-mono text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </label>

            <label className="block">
              <span className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-600">
                API Key
                {savedConfig?.hasApiKey && (
                  <span className="font-normal text-lime-700">已保存</span>
                )}
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="new-password"
                required={!savedConfig?.hasApiKey}
                maxLength={4096}
                placeholder={savedConfig?.hasApiKey ? '留空则保留原密钥' : '输入你的模型服务密钥'}
                className="h-12 w-full rounded-xl border border-zinc-200 bg-white px-4 font-mono text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </label>

            <div className="flex flex-col-reverse gap-3 border-t border-zinc-100 pt-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(pending)}
                onClick={() => void save(true)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 disabled:cursor-wait disabled:opacity-60"
              >
                {pending === 'test' ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <PlugZap size={16} />
                )}
                保存并测试连接
              </button>
              <button
                type="submit"
                disabled={Boolean(pending)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
              >
                {pending === 'save' && <LoaderCircle size={16} className="animate-spin" />}
                保存配置
              </button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
