import { useEffect, useState } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';

type NarrationStatus = 'idle' | 'playing' | 'paused';

export function LessonNarrator({ text, title }: { text: string; title: string }) {
  const [status, setStatus] = useState<NarrationStatus>('idle');
  const supported = typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!supported || !text.trim()) return null;

  const speak = () => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.95;
    utterance.pitch = 1;
    const voice = window.speechSynthesis.getVoices().find((item) => item.lang.startsWith('zh'));
    if (voice) utterance.voice = voice;
    utterance.onend = () => setStatus('idle');
    utterance.onerror = () => setStatus('idle');
    setStatus('playing');
    window.speechSynthesis.speak(utterance);
  };

  const pause = () => {
    window.speechSynthesis.pause();
    setStatus('paused');
  };

  const resume = () => {
    window.speechSynthesis.resume();
    setStatus('playing');
  };

  const stop = () => {
    window.speechSynthesis.cancel();
    setStatus('idle');
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
        <Volume2 size={14} />
        听本节
      </span>
      {status === 'idle' ? (
        <button
          type="button"
          onClick={speak}
          className="flex h-8 items-center gap-1 rounded-lg bg-zinc-950 px-3 text-[11px] font-semibold text-white hover:bg-violet-700"
          aria-label={`朗读本节：${title}`}
        >
          <Play size={12} />
          朗读
        </button>
      ) : status === 'playing' ? (
        <button
          type="button"
          onClick={pause}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-[11px] font-semibold text-zinc-600"
        >
          <Pause size={12} />
          暂停
        </button>
      ) : (
        <button
          type="button"
          onClick={resume}
          className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-[11px] font-semibold text-zinc-600"
        >
          <Play size={12} />
          继续
        </button>
      )}
      {status !== 'idle' ? (
        <button
          type="button"
          onClick={stop}
          className="flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-zinc-400 hover:text-red-600"
          aria-label="停止朗读"
        >
          <Square size={12} />
          停止
        </button>
      ) : null}
      <span className="ml-auto text-[9px] text-zinc-400">浏览器语音，不额外上传内容</span>
    </div>
  );
}
