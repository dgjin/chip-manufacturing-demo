import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { Film, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { SiliconPurificationAnimation } from '@/components/process/SiliconPurification';
import { WaferManufacturingAnimation } from '@/components/process/WaferManufacturing';
import { PhotolithographyAnimation } from '@/components/process/Photolithography';
import { EtchingAnimation } from '@/components/process/Etching';
import { IonImplantationAnimation } from '@/components/process/IonImplantation';
import { ThinFilmDepositionAnimation } from '@/components/process/ThinFilmDeposition';
import { CMPAnimation } from '@/components/process/CMP';
import { MetallizationAnimation } from '@/components/process/Metallization';
import { PackagingAnimation } from '@/components/process/Packaging';
import { TestingAnimation } from '@/components/process/Testing';
import { getNarrationAudioUrl, useSpeech } from '@/hooks/useSpeech';
import type { LessonMedia, ProcessAnimationId } from '@/types/learning';

const animationMap: Record<ProcessAnimationId, ComponentType> = {
  'silicon-purification': SiliconPurificationAnimation,
  'wafer-manufacturing': WaferManufacturingAnimation,
  photolithography: PhotolithographyAnimation,
  etching: EtchingAnimation,
  'ion-implantation': IonImplantationAnimation,
  'thin-film-deposition': ThinFilmDepositionAnimation,
  cmp: CMPAnimation,
  metallization: MetallizationAnimation,
  packaging: PackagingAnimation,
  testing: TestingAnimation,
};

export function LessonMediaGallery({ media }: { media: LessonMedia[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [animationKey, setAnimationKey] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const { speak, stop } = useSpeech();
  const current = media[activeIndex] ?? media[0];

  useEffect(() => () => stop(), [stop]);

  if (!current) return null;
  const AnimationComponent = animationMap[current.processId];

  const selectMedia = (index: number) => {
    stop();
    setIsSpeaking(false);
    setActiveIndex(index);
    setAnimationKey((key) => key + 1);
    setIsPlaying(true);
  };

  const handleNarration = () => {
    if (isSpeaking) {
      stop();
      setIsSpeaking(false);
      return;
    }
    speak(getNarrationAudioUrl(current.processId), () => setIsSpeaking(false));
    setIsSpeaking(true);
  };

  return (
    <section className="mt-10 overflow-hidden rounded-[22px] border border-zinc-800 bg-[#080d18] text-white">
      <div className="flex flex-col gap-4 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-300">
            <Film size={18} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold">原有工艺图示与动画</h2>
              <span className="rounded-full bg-lime-300/10 px-2 py-0.5 text-[9px] font-semibold text-lime-300">
                原项目交互材料
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              结合动态图示，观察本节概念的实际过程
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((value) => !value)}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={isPlaying ? '暂停工艺动画' : '播放工艺动画'}
            aria-pressed={!isPlaying}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? '暂停' : '播放'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAnimationKey((key) => key + 1);
              setIsPlaying(true);
            }}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <RotateCcw size={13} />
            重播
          </button>
        </div>
      </div>

      {media.length > 1 && (
        <div
          className="flex gap-2 overflow-x-auto border-b border-white/10 px-5 py-3 sm:px-6"
          role="tablist"
          aria-label="相关工艺材料"
        >
          {media.map((item, index) => (
            <button
              key={item.processId}
              type="button"
              role="tab"
              aria-selected={activeIndex === index}
              onClick={() => selectMedia(index)}
              className={`min-h-9 shrink-0 rounded-lg px-3 text-[11px] font-semibold transition-colors ${activeIndex === index ? 'bg-violet-500 text-white' : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'}`}
            >
              {item.title}
            </button>
          ))}
        </div>
      )}

      <div
        className={`relative mx-auto aspect-[4/3] max-h-[440px] w-full ${isPlaying ? '' : 'paused-animation'}`}
        role="img"
        aria-label={`${current.title}动态示意图`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.13),transparent_68%)]" />
        <AnimationComponent key={`${current.processId}-${animationKey}`} />
      </div>

      <div className="border-t border-white/10 px-5 py-4 sm:px-6">
        <p className="text-xs leading-6 text-slate-400">
          <span className="mr-2 font-semibold text-slate-200">{current.title}</span>
          {current.caption}
        </p>
        <button
          type="button"
          onClick={handleNarration}
          className={`mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${isSpeaking ? 'border-violet-400 bg-violet-500/20 text-violet-200' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'}`}
        >
          {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
          {isSpeaking ? '停止原工艺讲解' : '播放原工艺讲解'}
        </button>
      </div>
    </section>
  );
}
