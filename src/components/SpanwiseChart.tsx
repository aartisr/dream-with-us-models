import { useMemo, useState } from 'react';
import type { ParsedVsp3Model } from '../types/vsp3';
import { computeSpanwiseLiftDistribution } from '../utils/spanwiseAero';

interface SpanwiseChartProps {
  model: ParsedVsp3Model;
  mach: number;
}

/**
 * Interactive Prandtl Lifting-Line spanwise lift distribution chart comparing actual wing loading
 * against the ideal elliptical optimum, with live AoA slider and stall-onset marker.
 */
export function SpanwiseChart({ model, mach }: SpanwiseChartProps) {
  const [aoa, setAoa] = useState(2);
  const [showEllipse, setShowEllipse] = useState(true);
  const [metric, setMetric] = useState<'load' | 'cl'>('load');

  const result = useMemo(
    () => computeSpanwiseLiftDistribution(model, aoa, mach),
    [model, aoa, mach]
  );

  if (!result) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
        Spanwise lifting-line distribution requires at least one Wing component in the active <span className="font-mono">.vsp3</span> model.
      </div>
    );
  }

  const width = 720;
  const height = 276;
  const pad = { top: 24, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const vals = result.stations.flatMap((s) =>
    metric === 'load'
      ? showEllipse
        ? [s.normalizedLoad, s.ellipticRef]
        : [s.normalizedLoad]
      : [s.clLocal]
  );
  const maxY = Math.max(0.2, ...vals) * 1.15;
  const minY = Math.min(0, ...vals);

  const xScale = (eta: number) => pad.left + eta * plotW;
  const yScale = (v: number) => pad.top + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;

  const mainPath = result.stations
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xScale(s.eta).toFixed(1)} ${yScale(metric === 'load' ? s.normalizedLoad : s.clLocal).toFixed(1)}`)
    .join(' ');

  const ellipsePath = result.stations
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xScale(s.eta).toFixed(1)} ${yScale(s.ellipticRef).toFixed(1)}`)
    .join(' ');

  const yTicks = 5;
  const tickVals = Array.from({ length: yTicks }, (_, i) => minY + ((maxY - minY) * i) / (yTicks - 1));
  const peakStation = result.stations.find((s) => Math.abs(s.eta - result.stallOnsetEta) < 0.001) ?? result.stations[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setMetric('load')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                metric === 'load' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Lift Loading
            </button>
            <button
              type="button"
              onClick={() => setMetric('cl')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                metric === 'cl' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Local Cl(y)
            </button>
          </div>

          <label className="flex items-center gap-2 text-slate-600">
            <span className="font-medium">AoA</span>
            <input
              type="range"
              min={-2}
              max={10}
              step={0.5}
              value={aoa}
              onChange={(e) => setAoa(Number(e.target.value))}
              className="h-1.5 w-24 cursor-pointer accent-blue-600"
            />
            <span className="w-10 font-mono tabular-nums text-slate-900">{aoa.toFixed(1)}°</span>
          </label>

          {metric === 'load' && (
            <button
              type="button"
              onClick={() => setShowEllipse((v) => !v)}
              className={`rounded-md border px-2 py-1 text-xs font-medium ${
                showEllipse ? 'border-slate-300 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              Ideal ellipse
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] tabular-nums text-slate-600">
          <span>CL <strong className="text-slate-900">{result.totalCL.toFixed(3)}</strong></span>
          <span className="text-slate-300">|</span>
          <span>e <strong className="text-blue-700">{result.oswaldE.toFixed(3)}</strong></span>
          <span className="text-slate-300">|</span>
          <span>Peak Cl @ <strong className="text-slate-900">{(result.stallOnsetEta * 100).toFixed(0)}%</strong> span</span>
        </div>
      </div>

      <div className="max-w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[540px] select-none sm:min-w-0"
          role="img"
          aria-label="Spanwise lift distribution"
        >
          {tickVals.map((tv) => (
            <g key={tv}>
              <line x1={pad.left} x2={width - pad.right} y1={yScale(tv)} y2={yScale(tv)} stroke="#f1f5f9" strokeWidth={1} />
              <text x={pad.left - 10} y={yScale(tv) + 4} textAnchor="end" className="fill-slate-400 font-mono text-[10px]">
                {tv.toFixed(2)}
              </text>
            </g>
          ))}

          {[0, 0.25, 0.5, 0.75, 1].map((eta) => (
            <g key={eta}>
              <line x1={xScale(eta)} x2={xScale(eta)} y1={pad.top} y2={height - pad.bottom} stroke="#f8fafc" strokeWidth={1} />
              <text x={xScale(eta)} y={height - pad.bottom + 18} textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
                {(eta * 100).toFixed(0)}%
              </text>
            </g>
          ))}

          {metric === 'load' && showEllipse && (
            <path d={ellipsePath} fill="none" stroke="#94a3b8" strokeWidth={1.6} strokeDasharray="5 4" />
          )}

          <path d={mainPath} fill="none" stroke="#2563eb" strokeWidth={2.25} />

          {metric === 'cl' && peakStation && (
            <g>
              <circle cx={xScale(peakStation.eta)} cy={yScale(peakStation.clLocal)} r={5} fill="#d97706" />
              <text
                x={Math.min(width - pad.right - 40, Math.max(pad.left + 40, xScale(peakStation.eta)))}
                y={Math.max(pad.top + 10, yScale(peakStation.clLocal) - 10)}
                textAnchor="middle"
                className="fill-amber-700 font-mono text-[10px] font-medium"
              >
                Peak Cl {peakStation.clLocal.toFixed(2)}
              </text>
            </g>
          )}

          <text x={pad.left + plotW / 2} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[11px]">
            Semi-span position 2y / b (0% root → 100% tip)
          </text>
        </svg>
      </div>

      <p className="text-[11px] text-slate-500">
        Prandtl lifting-line estimate for <span className="font-mono">{result.wingName}</span> (AR {result.aspectRatio.toFixed(2)}
        {result.hasWinglet ? ` → eff. AR ${result.effectiveAR.toFixed(2)} with winglet` : ''}, Mach {mach.toFixed(2)}).
      </p>
    </div>
  );
}
