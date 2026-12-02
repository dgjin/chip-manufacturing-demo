import { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { adhesivePeel, implantProfile, simulations } from '@/lib/simulations';

type Model = 'implant-profile' | 'adhesive-peel';

export function LessonSimulation({ model, title }: { model: Model; title?: string }) {
  const config = simulations[model];
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(config.controls.map((control) => [control.key, control.initial]))
  );

  const result = useMemo(() => {
    if (model === 'adhesive-peel') {
      return adhesivePeel(values.coating, values.cure);
    }
    return implantProfile(values.energy, values.dose, values.tilt);
  }, [model, values]);

  const isImplant = model === 'implant-profile';
  const readouts = isImplant
    ? [
        {
          label: '结深',
          value: (() => {
            const implant = result as ReturnType<typeof implantProfile>;
            return `${implant.depthNm} nm（${implant.depthBand[0]}–${implant.depthBand[1]}）`;
          })(),
        },
        {
          label: '相对浓度',
          value: (result as ReturnType<typeof implantProfile>).concentration.toFixed(2),
        },
      ]
    : [
        {
          label: '剥离力',
          value: (() => {
            const peel = result as ReturnType<typeof adhesivePeel>;
            return `${peel.peelN} N/25mm（${peel.peelBand[0]}–${peel.peelBand[1]}）`;
          })(),
        },
        { label: '状态', value: (result as ReturnType<typeof adhesivePeel>).status },
      ];

  const implant = isImplant ? (result as ReturnType<typeof implantProfile>) : null;
  const width = 320;
  const height = 90;
  const peakX = implant ? Math.min(width - 24, 24 + implant.depthNm * 1.4) : 0;
  const peakY = implant ? Math.max(18, 30 + implant.depthNm * 0.35) : 0;

  return (
    <section className="mt-10 overflow-hidden rounded-[22px] border border-sky-200 bg-sky-50/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 px-5 py-3">
        <p className="flex items-center gap-2 text-sm font-bold text-sky-900">
          <SlidersHorizontal size={15} />
          {title || config.title}
        </p>
        <span className="text-[10px] font-medium text-sky-700/70">{config.note}</span>
      </div>

      <div className="grid gap-5 p-5 sm:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          {config.controls.map((control) => (
            <label key={control.key} className="block">
              <span className="flex items-baseline justify-between text-[11px] font-semibold text-zinc-600">
                {control.label}
                <span className="font-mono text-zinc-900">
                  {values[control.key]}
                  <span className="ml-0.5 text-[10px] font-normal text-zinc-400">
                    {control.unit}
                  </span>
                </span>
              </span>
              <input
                type="range"
                min={control.min}
                max={control.max}
                step={control.step}
                value={values[control.key]}
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    [control.key]: Number(event.target.value),
                  }))
                }
                aria-label={control.label}
                className="mt-1.5 w-full accent-sky-600"
              />
            </label>
          ))}
        </div>

        <div>
          {implant ? (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full"
              role="img"
              aria-label={`结深约 ${implant.depthNm} 纳米`}
            >
              <line x1="8" y1={height - 8} x2={width - 8} y2={height - 8} stroke="#cbd5e1" />
              <path
                d={`M8 ${height - 8} C ${peakX * 0.4} ${height - 8}, ${peakX - 30} ${peakY}, ${peakX} ${peakY} C ${peakX + 30} ${peakY}, ${width - 40} ${height - 8}, ${width - 8} ${height - 8}`}
                fill="rgba(14,165,233,0.18)"
                stroke="#0284c7"
                strokeWidth="2"
              />
              <line
                x1={peakX}
                y1={peakY}
                x2={peakX}
                y2={height - 8}
                stroke="#0284c7"
                strokeDasharray="3 3"
              />
              <text x={peakX} y={peakY - 6} textAnchor="middle" fontSize="10" fill="#0369a1">
                {implant.depthNm} nm
              </text>
            </svg>
          ) : (
            <div className="flex h-[90px] items-end gap-2" aria-hidden="true">
              {[0.4, 0.55, 0.7, 0.85, 1, 0.7, 0.5].map((ratio, index) => (
                <div
                  key={index}
                  className="flex-1 rounded-t bg-sky-300/70"
                  style={{ height: `${ratio * 100}%` }}
                />
              ))}
            </div>
          )}

          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
            {readouts.map((item) => (
              <div key={item.label} className="rounded-lg bg-white/80 px-2.5 py-2">
                <p className="text-zinc-400">{item.label}</p>
                <p className="font-semibold text-zinc-800">{item.value}</p>
              </div>
            ))}
          </div>
          {isImplant && implant?.channeling ? (
            <p className="mt-2 text-[11px] text-amber-700">{implant.note}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
