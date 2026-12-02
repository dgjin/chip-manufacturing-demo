import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Pause, Play, Volume2 } from 'lucide-react';
import { aiApi } from '@/lib/learningApi';

type NarrationVoice = { key: string; label: string };

const VOICES: NarrationVoice[] = [
  { key: 'warm', label: '温暖女声' },
  { key: 'lively', label: '轻快女声' },
  { key: 'sunny', label: '自然男声' },
  { key: 'news', label: '播音男声' },
];

const SPEEDS = [0.9, 1, 1.15, 1.3];
const VOICE_STORAGE_KEY = 'zhixu:narration-voice';

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function storedVoice(): string {
  if (typeof window === 'undefined') return 'warm';
  const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
  return VOICES.some((voice) => voice.key === saved) ? (saved as string) : 'warm';
}

export function LessonNarrator({
  courseId,
  lessonId,
  title,
  fallbackText,
}: {
  courseId: string;
  lessonId: string;
  title: string;
  fallbackText: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const autoplayRef = useRef(false);
  const [voice, setVoice] = useState(storedVoice);
  const [speed, setSpeed] = useState(1);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const [browserFallback, setBrowserFallback] = useState(false);

  const releaseUrl = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    };
  }, []);

  // 页面空闲时先把这一节的语音合成好，用户点播放时通常已经缓存
  useEffect(() => {
    const schedule =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? window.requestIdleCallback
        : (callback: () => void) => setTimeout(callback, 4000);
    const handle = schedule(() => {
      void aiApi.warmNarration({ courseId, lessonId, voice }).catch(() => {});
    });
    return () => {
      if (typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(handle as number);
      }
    };
  }, [courseId, lessonId, voice]);

  // 换音色：停掉当前播放、作废旧音频，下次播放按新音色重新生成
  const changeVoice = (next: string) => {
    setVoice(next);
    window.localStorage.setItem(VOICE_STORAGE_KEY, next);
    audioRef.current?.pause();
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    releaseUrl();
    if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
  };

  const loadAudio = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await aiApi.narrate({ courseId, lessonId, voice });
      setVoiceNote(result.voiceFallback ? '该音色还没生成，已用温暖女声播放' : '');
      const objectUrl = URL.createObjectURL(result.blob);
      urlRef.current = objectUrl;
      setUrl(objectUrl);
      return objectUrl;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '语音生成失败');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const start = async () => {
    let source = url;
    if (!source) {
      autoplayRef.current = true;
      source = await loadAudio();
      if (!source) {
        // 服务端语音不可用时直接降级到浏览器朗读，不额外要求用户再点一次
        setBrowserFallback(true);
        speakInBrowser();
        return;
      }
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
    try {
      await audio.play();
    } catch {
      setPlaying(false);
    }
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio || !url) {
      void start();
      return;
    }
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  };

  const speakInBrowser = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(fallbackText);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.95;
    const match = window.speechSynthesis.getVoices().find((item) => item.lang.startsWith('zh'));
    if (match) utterance.voice = match;
    utterance.onend = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  const progress = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className="mt-4 rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
          <Volume2 size={14} />
          听本节
        </span>
        <button
          type="button"
          onClick={toggle}
          disabled={loading}
          aria-label={playing ? '暂停朗读' : `朗读本节：${title}`}
          className="flex h-8 items-center gap-1 rounded-lg bg-zinc-950 px-3 text-[11px] font-semibold text-white hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? (
            <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-white/40 border-t-white" />
          ) : playing ? (
            <Pause size={12} />
          ) : (
            <Play size={12} />
          )}
          {loading ? '生成中' : playing ? '暂停' : url ? '播放' : 'AI 朗读'}
        </button>

        <label className="sr-only" htmlFor="narration-voice">
          朗读音色
        </label>
        <select
          id="narration-voice"
          value={voice}
          onChange={(event) => changeVoice(event.target.value)}
          className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 outline-none focus:border-violet-400"
        >
          {VOICES.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="narration-speed">
          语速
        </label>
        <select
          id="narration-speed"
          value={speed}
          onChange={(event) => {
            const next = Number(event.target.value);
            setSpeed(next);
            if (audioRef.current) audioRef.current.playbackRate = next;
          }}
          className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 outline-none focus:border-violet-400"
        >
          {SPEEDS.map((item) => (
            <option key={item} value={item}>
              {item}×
            </option>
          ))}
        </select>

        <span className="ml-auto text-[9px] text-zinc-400">
          {browserFallback
            ? '浏览器语音'
            : voiceNote
              ? voiceNote
              : error
                ? 'AI 语音不可用'
                : '神经语音 · 首听需生成，之后秒开'}
        </span>
      </div>

      {url || playing ? (
        <div className="mt-2 flex items-center gap-2">
          <span className="w-9 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-400">
            {formatTime(current)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.5}
            value={Math.min(current, duration || 0)}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (audioRef.current) audioRef.current.currentTime = next;
              setCurrent(next);
            }}
            aria-label="朗读进度"
            className="h-1 flex-1 cursor-pointer appearance-none rounded-full bg-zinc-200 accent-violet-600"
            style={{
              background: `linear-gradient(to right, rgb(124 58 237) ${progress}%, rgb(228 228 231) ${progress}%)`,
            }}
          />
          <span className="w-9 shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">
            {formatTime(duration)}
          </span>
        </div>
      ) : null}

      {error ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[10px] leading-4 text-amber-800">
          <AlertCircle size={12} className="shrink-0" />
          <span>{browserFallback ? 'AI 语音不可用，已改用浏览器语音朗读。' : error}</span>
          {!browserFallback ? (
            <button
              type="button"
              onClick={() => {
                setBrowserFallback(true);
                speakInBrowser();
              }}
              className="rounded-md bg-white px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200"
            >
              改用浏览器朗读
            </button>
          ) : null}
        </div>
      ) : null}

      {url ? (
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={(event) => {
            const audio = event.currentTarget;
            setDuration(audio.duration || 0);
            audio.playbackRate = speed;
            if (autoplayRef.current) {
              autoplayRef.current = false;
              void audio.play();
            }
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrent(0);
          }}
          onTimeUpdate={(event) => setCurrent(event.currentTarget.currentTime)}
          onError={() => {
            setError('音频播放失败，请重试或用浏览器朗读');
            setPlaying(false);
          }}
          className="hidden"
        />
      ) : null}
    </div>
  );
}
