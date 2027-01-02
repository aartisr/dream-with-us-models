import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ParsedVsp3Model } from '../types/vsp3';
import { evaluateSweetSpots } from '../utils/geometryOptimizer';
import { analyzeStability, MASS_PRESETS } from '../utils/stabilityAnalyzer';

interface SweetSpotPanelProps {
  model: ParsedVsp3Model;
  mach: number;
  totalSwetM2: number;
  sRefM2: number;
}

export function SweetSpotPanel({ model, mach, totalSwetM2, sRefM2 }: SweetSpotPanelProps) {
  const report = useMemo(() => {
    const preset =
      model.bbox.xLen < 12
        ? MASS_PRESETS[3]
        : model.bbox.xLen < 35
          ? MASS_PRESETS[2]
          : model.bbox.xLen < 45
            ? MASS_PRESETS[1]
            : MASS_PRESETS[0];
    const stability = analyzeStability(model, preset);
    return evaluateSweetSpots({ model, mach, totalSwetM2, sRefM2, stability });
  }, [model, mach, totalSwetM2, sRefM2]);

  if (report.tracks.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
        No wing or fuselage geometry detected for fineness sweet-spot evaluation.
      </div>
    );
  }

  const pctOnTrack = (v: number, min: number, max: number) =>
    Math.min(100, Math.max(0, ((v - min) / Math.max(1e-6, max - min)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-500">
          Deterministic subsonic transport benchmarks evaluated at Mach {mach.toFixed(2)}.
        </span>
        <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
          {report.optimalCount} / {report.totalCount} in sweet spot
        </span>
      </div>

      {/* Benchmark Range Tracks */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {report.tracks.map((t) => {
          const bandLeft = pctOnTrack(t.sweetMin, t.minTrack, t.maxTrack);
          const bandRight = pctOnTrack(t.sweetMax, t.minTrack, t.maxTrack);
          const markerPos = pctOnTrack(t.value, t.minTrack, t.maxTrack);
          const dotColor =
            t.status === 'optimal'
              ? 'bg-emerald-600 ring-emerald-100'
              : t.status === 'caution'
                ? 'bg-amber-500 ring-amber-100'
                : 'bg-red-600 ring-red-100';

          return (
            <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-800">{t.label}</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                  {t.value.toFixed(t.unit === '%' ? 1 : 2)}
                  {t.unit}
                </span>
              </div>

              <div className="relative h-2 w-full rounded-full bg-slate-100">
                <div
                  className="absolute top-0 bottom-0 rounded-full bg-emerald-100 border border-emerald-300/60"
                  style={{ left: `${bandLeft}%`, width: `${Math.max(4, bandRight - bandLeft)}%` }}
                  title={`Sweet spot: ${t.sweetMin}–${t.sweetMax}${t.unit}`}
                />
                <div
                  className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ${dotColor}`}
                  style={{ left: `${markerPos}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="truncate">{t.note}</span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400 ml-2">
                  [{t.sweetMin}–{t.sweetMax}{t.unit}]
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Ranked Actionable Recommendations */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-slate-900">Ranked Engineering Observations</h3>
        {report.recommendations.map((rec) => (
          <div
            key={rec.id}
            className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
          >
            {rec.priority === 'info' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : rec.priority === 'high' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            )}
            <div className="space-y-0.5">
              <div className="font-medium text-slate-900">{rec.title}</div>
              <p className="text-slate-600 leading-relaxed">{rec.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
