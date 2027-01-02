import { useState } from 'react';
import type { PolarPoint } from '../types/aero';
import { findPolarAtAoA, formatMetric } from '../utils/aeroMath';

export type PolarMetricKey = 'lod_w' | 'cl_w' | 'cd_w';

interface PolarChartProps {
  primaryPolar: readonly PolarPoint[];
  primaryLabel: string;
  secondaryPolar?: readonly PolarPoint[];
  secondaryLabel?: string;
  metric: PolarMetricKey;
  mach?: number;
}

const METRIC_META: Record<PolarMetricKey, { title: string; decimals: number; axisLabel: string }> = {
  lod_w: { title: 'Lift-to-drag ratio (L/D)', decimals: 2, axisLabel: 'L/D' },
  cl_w: { title: 'Lift coefficient (CL)', decimals: 3, axisLabel: 'CL' },
  cd_w: { title: 'Drag coefficient (CD)', decimals: 4, axisLabel: 'CD' },
};

/**
 * Clean single- or dual-series SVG polar chart supporting built-in pairs,
 * standalone uploaded models, and custom cross-model comparisons.
 */
export function PolarChart({
  primaryPolar,
  primaryLabel,
  secondaryPolar,
  secondaryLabel,
  metric,
  mach,
}: PolarChartProps) {
  const hasSecondary = Boolean(secondaryPolar && secondaryPolar.length > 0);
  const initialAoa =
    findPolarAtAoA(primaryPolar, 2)?.aoa_deg ?? primaryPolar[Math.floor(primaryPolar.length / 2)]?.aoa_deg ?? 0;
  const [hoveredAoa, setHoveredAoa] = useState<number>(initialAoa);

  if (primaryPolar.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
        No polar points available. Upload a model containing a wing surface or attach a VSPAERO <span className="font-mono">.polar</span> file.
      </div>
    );
  }

  const width = 720;
  const height = 276;
  const pad = { top: 20, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allPts = hasSecondary && secondaryPolar ? [...primaryPolar, ...secondaryPolar] : [...primaryPolar];
  const minAoa = Math.min(...allPts.map((p) => p.aoa_deg));
  const maxAoa = Math.max(...allPts.map((p) => p.aoa_deg));
  const vals = allPts.map((p) => p[metric]);
  const rawMinY = Math.min(...vals);
  const rawMaxY = Math.max(...vals);
  const yMargin = (rawMaxY - rawMinY) * 0.14 || 0.05;
  const minY = rawMinY - yMargin;
  const maxY = rawMaxY + yMargin;

  const xScale = (aoa: number) =>
    pad.left + ((aoa - minAoa) / (maxAoa - minAoa || 1)) * plotW;
  const yScale = (y: number) =>
    pad.top + plotH - ((y - minY) / (maxY - minY || 1)) * plotH;

  const toPath = (pts: readonly PolarPoint[]) =>
    pts
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${xScale(p.aoa_deg).toFixed(1)} ${yScale(p[metric]).toFixed(1)}`
      )
      .join(' ');

  const yTicks = 5;
  const yTickValues = Array.from(
    { length: yTicks },
    (_, i) => minY + ((maxY - minY) * i) / (yTicks - 1)
  );

  const activePrimary = findPolarAtAoA(primaryPolar, hoveredAoa, 1.5);
  const activeSecondary = secondaryPolar ? findPolarAtAoA(secondaryPolar, hoveredAoa, 1.5) : undefined;
  const meta = METRIC_META[metric];

  // Peak marker for L/D curve
  const peakPt =
    metric === 'lod_w'
      ? primaryPolar.reduce((best, pt) => (pt.lod_w > best.lod_w ? pt : best), primaryPolar[0])
      : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2 font-medium text-blue-700">
            <span className="inline-block h-0.5 w-5 rounded bg-blue-600" />
            {primaryLabel}
          </span>
          {hasSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-2 font-medium text-slate-600">
              <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-slate-500" />
              {secondaryLabel}
            </span>
          )}
        </div>

        {activePrimary && (
          <div className="flex flex-wrap items-center gap-x-2.5 font-mono text-[11px] tabular-nums text-slate-600">
            <span className="text-slate-900 font-medium">AoA {activePrimary.aoa_deg.toFixed(1)}°</span>
            <span className="text-slate-300">|</span>
            <span className="text-blue-700">
              {meta.axisLabel} {formatMetric(activePrimary[metric], meta.decimals)}
            </span>
            {activeSecondary && (
              <>
                <span className="text-slate-300">|</span>
                <span className="text-slate-600">
                  Ref {formatMetric(activeSecondary[metric], meta.decimals)}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="max-w-full overflow-x-auto" role="region" aria-label="Polar chart" tabIndex={0}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[540px] cursor-crosshair select-none sm:min-w-0"
          role="img"
          aria-label={`${meta.title} versus angle of attack${mach ? ` at Mach ${mach.toFixed(2)}` : ''}`}
        >
          {yTickValues.map((tv) => {
            const y = yScale(tv);
            return (
              <g key={tv}>
                <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#f1f5f9" strokeWidth={1} />
                <text
                  x={pad.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px] tabular-nums"
                >
                  {tv.toFixed(metric === 'cd_w' ? 3 : metric === 'cl_w' ? 2 : 1)}
                </text>
              </g>
            );
          })}

          {primaryPolar.map((p) => {
            const x = xScale(p.aoa_deg);
            const isHovered = activePrimary && Math.abs(activePrimary.aoa_deg - p.aoa_deg) < 0.05;
            return (
              <g key={p.aoa_deg}>
                {isHovered && (
                  <line
                    x1={x}
                    x2={x}
                    y1={pad.top}
                    y2={height - pad.bottom}
                    stroke="#cbd5e1"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}
                <text
                  x={x}
                  y={height - pad.bottom + 18}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[10px] tabular-nums"
                >
                  {p.aoa_deg.toFixed(0)}°
                </text>
              </g>
            );
          })}

          {hasSecondary && secondaryPolar && (
            <path
              d={toPath(secondaryPolar)}
              fill="none"
              stroke="#64748b"
              strokeWidth={1.75}
              strokeDasharray="5 4"
            />
          )}

          <path d={toPath(primaryPolar)} fill="none" stroke="#2563eb" strokeWidth={2.25} />

          {peakPt && (
            <g>
              <circle
                cx={xScale(peakPt.aoa_deg)}
                cy={yScale(peakPt.lod_w)}
                r={6}
                fill="#dbeafe"
              />
              <text
                x={xScale(peakPt.aoa_deg)}
                y={Math.max(pad.top + 10, yScale(peakPt.lod_w) - 10)}
                textAnchor="middle"
                className="fill-blue-700 font-mono text-[10px] font-medium"
              >
                Peak {peakPt.lod_w.toFixed(1)} @ {peakPt.aoa_deg.toFixed(0)}°
              </text>
            </g>
          )}

          {primaryPolar.map((p) => {
            const secP = secondaryPolar?.find((lp) => Math.abs(lp.aoa_deg - p.aoa_deg) < 0.05);
            const x = xScale(p.aoa_deg);
            const isHovered = activePrimary && Math.abs(activePrimary.aoa_deg - p.aoa_deg) < 0.05;
            const slotW = plotW / Math.max(1, primaryPolar.length);
            return (
              <g key={`pt-${p.aoa_deg}`}>
                {secP && (
                  <circle cx={x} cy={yScale(secP[metric])} r={isHovered ? 4 : 2.5} fill="#64748b" />
                )}
                <circle cx={x} cy={yScale(p[metric])} r={isHovered ? 4.5 : 3} fill="#2563eb" />
                <rect
                  x={x - slotW / 2}
                  y={pad.top}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoveredAoa(p.aoa_deg)}
                  onPointerDown={() => setHoveredAoa(p.aoa_deg)}
                />
              </g>
            );
          })}

          <text
            x={pad.left + plotW / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-slate-400 text-[11px]"
          >
            Angle of Attack (deg)
          </text>
        </svg>
      </div>
    </div>
  );
}
