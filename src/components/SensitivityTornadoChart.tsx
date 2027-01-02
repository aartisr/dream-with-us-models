import { useMemo, useState } from 'react';
import type { ParsedVsp3Model } from '../types/vsp3';
import {
  computeSensitivityTornado,
  SENSITIVITY_TARGETS,
  type SensitivityTargetKey,
} from '../utils/sensitivityAnalyzer';
import type { FlightCondition } from '../utils/vsp3Analyzer';

interface SensitivityTornadoChartProps {
  model: ParsedVsp3Model;
  flightCondition: FlightCondition;
}

export function SensitivityTornadoChart({
  model,
  flightCondition,
}: SensitivityTornadoChartProps) {
  const [targetKey, setTargetKey] = useState<SensitivityTargetKey>('peak_lod');

  const result = useMemo(
    () => computeSensitivityTornado(model, flightCondition, targetKey),
    [model, flightCondition, targetKey]
  );

  const maxAbsPct = useMemo(() => {
    const m = result.drivers.reduce(
      (best, d) => Math.max(best, Math.abs(d.lowDeltaPct), Math.abs(d.highDeltaPct)),
      0.5
    );
    return Math.ceil(m * 1.15 * 10) / 10;
  }, [result]);

  if (result.drivers.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
        No perturbable wing, fuselage, or pod parameters detected on this model.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <span className="font-semibold text-slate-900">OAT Sensitivity Tornado (±5% / ±2°)</span>
          <span className="ml-2 font-mono text-[11px] tabular-nums text-slate-500">
            Baseline: {result.baselineVal.toFixed(result.target.decimals)} {result.target.unit}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5">
          {SENSITIVITY_TARGETS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTargetKey(t.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                targetKey === t.key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between text-[11px] text-slate-500 pb-2 border-b border-slate-100">
          <span>Design driver (sorted by total swing)</span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-400" />
              -5% / -2° input
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
              +5% / +2° input
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {result.drivers.map((d) => {
            const toBarPct = (deltaPct: number) => Math.min(48, (Math.abs(deltaPct) / maxAbsPct) * 48);
            const lowW = toBarPct(d.lowDeltaPct);
            const highW = toBarPct(d.highDeltaPct);
            const lowLeft = d.lowDeltaPct < 0 ? 50 - lowW : 50;
            const highLeft = d.highDeltaPct < 0 ? 50 - highW : 50;

            return (
              <div key={d.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[180px_1fr_110px] sm:items-center text-xs">
                <div className="flex items-baseline justify-between sm:justify-start sm:gap-2">
                  <span className="font-medium text-slate-800">{d.label}</span>
                  <span className="font-mono text-[10px] text-slate-400">{d.perturbationLabel}</span>
                </div>

                <div className="relative h-6 rounded bg-slate-50 border border-slate-100">
                  {/* Center zero line */}
                  <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
                  {/* Low perturbation bar */}
                  {lowW > 0.2 && (
                    <div
                      className="absolute top-1 bottom-1 rounded-xs bg-slate-400/90"
                      style={{ left: `${lowLeft}%`, width: `${lowW}%` }}
                      title={`Low input: ${d.lowDeltaPct >= 0 ? '+' : ''}${d.lowDeltaPct.toFixed(2)}%`}
                    />
                  )}
                  {/* High perturbation bar */}
                  {highW > 0.2 && (
                    <div
                      className="absolute top-1 bottom-1 rounded-xs bg-blue-600/90"
                      style={{ left: `${highLeft}%`, width: `${highW}%` }}
                      title={`High input: ${d.highDeltaPct >= 0 ? '+' : ''}${d.highDeltaPct.toFixed(2)}%`}
                    />
                  )}
                </div>

                <div className="text-right font-mono text-[11px] tabular-nums text-slate-600">
                  {d.lowDeltaPct >= 0 ? '+' : ''}
                  {d.lowDeltaPct.toFixed(1)}% / {d.highDeltaPct >= 0 ? '+' : ''}
                  {d.highDeltaPct.toFixed(1)}%
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-mono text-[10px] text-slate-400 tabular-nums">
          <span>-{maxAbsPct.toFixed(1)}%</span>
          <span>0% (baseline)</span>
          <span>+{maxAbsPct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}
