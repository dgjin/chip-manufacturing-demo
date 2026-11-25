import {
  BookOpen,
  Brain,
  Camera,
  ChartNoAxesColumnIncreasing,
  Coffee,
  Cpu,
  Languages,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { accentStyles } from '@/lib/learning';
import type { CourseAccent } from '@/types/learning';

const iconMap: Record<string, LucideIcon> = {
  cpu: Cpu,
  brain: Brain,
  camera: Camera,
  chart: ChartNoAxesColumnIncreasing,
  languages: Languages,
  coffee: Coffee,
  book: BookOpen,
};

export function CourseArtwork({
  accent,
  icon,
  compact = false,
}: {
  accent: CourseAccent;
  icon: string;
  compact?: boolean;
}) {
  const Icon = iconMap[icon] ?? BookOpen;
  const palette = accentStyles[accent];

  return (
    <div
      className={`relative isolate overflow-hidden ${compact ? 'h-full min-h-28' : 'h-40'}`}
      style={{ backgroundColor: palette.background, color: palette.foreground }}
      aria-hidden="true"
    >
      <div className="absolute -right-7 -top-12 h-36 w-36 rounded-full border-[22px] border-current opacity-[0.09]" />
      <div className="absolute -bottom-10 -left-4 h-28 w-28 rotate-12 rounded-3xl border-[16px] border-current opacity-[0.08]" />
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.11]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id={`dots-${accent}`} width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#dots-${accent})`} />
      </svg>
      <div
        className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-3 items-center justify-center rounded-[26px] border border-white/60 bg-white/45 shadow-[0_12px_30px_rgba(30,30,30,0.08)] backdrop-blur-sm ${compact ? 'h-16 w-16' : 'h-20 w-20'}`}
      >
        <Icon size={compact ? 29 : 36} strokeWidth={1.45} />
      </div>
      <span className="absolute bottom-4 right-5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] opacity-60">
        Learn / Explore
      </span>
    </div>
  );
}
