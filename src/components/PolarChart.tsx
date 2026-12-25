import { useState } from 'react';
import type { PolarPoint } from '../types/aero';
import { findPolarAtAoA, formatMetric } from '../utils/aeroMath';

export type PolarMetricKey = 'lod_w' | 'cl_w' | 'cd_w';

interface PolarChartProps {
  cleanPolar: readonly PolarPoint[];
  lngPolar: readonly PolarPoint[];
  metric: PolarMetricKey;
}

const METRIC_LABELS: Record<PolarMetricKey, { title: string; decimals: number }> = {
  lod_w: { title: 'Wake lift-to-drag ratio (L/Dw)', decimals: 2 },
  cl_w: { title: 'Wake lift coefficient (CLw)', decimals: 3 },
  cd_w: { title: 'Wake drag coefficient (CDw)', decimals: 4 },
};

/**
 * Dual-series SVG polar plot with interactive AoA crosshair readout.
 */
export function PolarChart({ cleanPolar, lngPolar, metric }: PolarChartProps) {
  const [hoveredAoa, setHoveredAoa] = useState<number>(2);

  if (cleanPolar.length === 0 || lngPolar.length === 0) {
    return (
      <div className="rounded-md border border-slate-200 bg-slate-50 p-6 text-xs text-slate-500">
        No VSPAERO polar data points available for this configuration.
      </div>
    );
  }

  const width = 680;
  const height = 280;
  const pad = { top: 20, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allPts = [...cleanPolar, ...lngPolar];
  const minAoa = Math.min(...allPts.map((p) => p.aoa_deg));
  const maxAoa = Math.max(...allPts.map((p) => p.aoa_deg));
  const vals = allPts.map((p) => p[metric]);
  const rawMinY = Math.min(...vals);
  const rawMaxY = Math.max(...vals);
  const yMargin = (rawMaxY - rawMinY) * 0.12 || 0.05;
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

  const activeClean = findPolarAtAoA(cleanPolar, hoveredAoa);
  const activeLng = findPolarAtAoA(lngPolar, hoveredAoa);
  const meta = METRIC_LABELS[metric];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-2 font-medium text-slate-800">
            <span className="inline-block h-0.5 w-5 bg-slate-700" />
            Clean baseline
          </span>
          <span className="inline-flex items-center gap-2 font-medium text-blue-700">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-blue-600" />
            APEX-LNG concept
          </span>
        </div>
        {activeClean && activeLng && (
          <div className="font-mono tabular-nums text-xs text-slate-700">
            AoA {activeClean.aoa_deg.toFixed(0)}°
            <span className="mx-2 text-slate-300">|</span>
            Clean {formatMetric(activeClean[metric], meta.decimals)}
            <span className="mx-2 text-slate-300">|</span>
            LNG {formatMetric(activeLng[metric], meta.decimals)}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto cursor-crosshair select-none"
        role="img"
        aria-label={`Mach 0.80 ${meta.title} versus angle of attack`}
      >
        {yTickValues.map((tv) => {
          const y = yScale(tv);
          return (
            <g key={tv}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 font-mono text-[10px] tabular-nums"
              >
                {tv.toFixed(metric === 'cd_w' ? 3 : metric === 'cl_w' ? 2 : 1)}
              </text>
            </g>
          );
        })}

        {cleanPolar.map((p) => {
          const x = xScale(p.aoa_deg);
          const isHovered = Math.abs(hoveredAoa - p.aoa_deg) < 0.05;
          return (
            <g key={p.aoa_deg}>
              <line
                x1={x}
                x2={x}
                y1={pad.top}
                y2={height - pad.bottom}
                stroke={isHovered ? '#94a3b8' : '#f1f5f9'}
                strokeWidth={1}
              />
              <text
                x={x}
                y={height - pad.bottom + 16}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[10px] tabular-nums"
              >
                {p.aoa_deg.toFixed(0)}°
              </text>
            </g>
          );
        })}

        <path d={toPath(cleanPolar)} fill="none" stroke="#334155" strokeWidth={2} />
        <path d={toPath(lngPolar)} fill="none" stroke="#2563eb" strokeWidth={2} strokeDasharray="6 4" />

        {cleanPolar.map((p) => {
          const lngP = lngPolar.find((lp) => Math.abs(lp.aoa_deg - p.aoa_deg) < 0.05);
          const x = xScale(p.aoa_deg);
          const isHovered = Math.abs(hoveredAoa - p.aoa_deg) < 0.05;
          return (
            <g key={`pt-${p.aoa_deg}`}>
              <circle cx={x} cy={yScale(p[metric])} r={isHovered ? 4.5 : 3} fill="#334155" />
              {lngP && (
                <circle cx={x} cy={yScale(lngP[metric])} r={isHovered ? 4.5 : 3} fill="#2563eb" />
              )}
              <rect
                x={x - plotW / (cleanPolar.length * 2)}
                y={pad.top}
                width={plotW / cleanPolar.length}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredAoa(p.aoa_deg)}
              />
            </g>
          );
        })}

        <text
          x={pad.left + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          className="fill-slate-500 text-[11px]"
        >
          Angle of Attack (deg)
        </text>
      </svg>
    </div>
  );
}
