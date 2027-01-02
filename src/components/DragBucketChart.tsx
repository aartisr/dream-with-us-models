import type { ParasiteComponent, PolarPoint } from '../types/aero';

interface DragBucketChartProps {
  polar: readonly PolarPoint[];
  parasiteComponents: readonly ParasiteComponent[];
  totalCd0: number;
}

/**
 * Decomposes total drag coefficient across AoA into Skin Friction, Form/Pressure,
 * and Lift-Induced components using real parasite component ratios.
 */
export function DragBucketChart({ polar, parasiteComponents, totalCd0 }: DragBucketChartProps) {
  if (polar.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
        Drag polar decomposition requires polar points (available for winged models or attached <span className="font-mono">.polar</span> files).
      </div>
    );
  }

  // Split CD0 into pure flat-plate skin friction vs form/pressure drag
  const frictionF = parasiteComponents.reduce((s, c) => s + c.s_wet_m2 * c.cf, 0);
  const totalF = parasiteComponents.reduce((s, c) => s + c.f_m2, 0);
  const frictionFrac = totalF > 0 ? Math.min(1, frictionF / totalF) : 0.8;

  const cdFriction = totalCd0 * frictionFrac;
  const cdForm = Math.max(0, totalCd0 - cdFriction);

  const series = polar.map((p) => {
    const baseCd0 = p.cd_o > 0 ? p.cd_o : totalCd0;
    const cdi = p.cd_i > 0 ? p.cd_i : Math.max(0, p.cd_tot - baseCd0);
    const fr = baseCd0 * frictionFrac;
    const fm = Math.max(0, baseCd0 - fr);
    return {
      aoa: p.aoa_deg,
      fr,
      fm,
      cdi,
      tot: fr + fm + cdi,
    };
  });

  const width = 720;
  const height = 260;
  const pad = { top: 20, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minAoa = Math.min(...series.map((s) => s.aoa));
  const maxAoa = Math.max(...series.map((s) => s.aoa));
  const maxY = Math.max(0.01, ...series.map((s) => s.tot)) * 1.12;

  const xS = (aoa: number) => pad.left + ((aoa - minAoa) / (maxAoa - minAoa || 1)) * plotW;
  const yS = (cd: number) => pad.top + plotH - (cd / maxY) * plotH;

  const bandPath = (upper: (d: typeof series[number]) => number, lower: (d: typeof series[number]) => number) => {
    const topPts = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xS(d.aoa).toFixed(1)} ${yS(upper(d)).toFixed(1)}`).join(' ');
    const botPts = [...series]
      .reverse()
      .map((d) => `L ${xS(d.aoa).toFixed(1)} ${yS(lower(d)).toFixed(1)}`)
      .join(' ');
    return `${topPts} ${botPts} Z`;
  };

  const yTicks = Array.from({ length: 5 }, (_, i) => (maxY * i) / 4);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-slate-700/80" />
            Skin Friction ({(cdFriction * 10000).toFixed(1)} cts)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-slate-400/80" />
            Form / Pressure ({(cdForm * 10000).toFixed(1)} cts)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-500/75" />
            Lift-Induced (CDi)
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500">1 count = 0.0001 CD</span>
      </div>

      <div className="max-w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full min-w-[540px] select-none sm:min-w-0" role="img" aria-label="Drag decomposition across AoA">
          {yTicks.map((tv) => (
            <g key={tv}>
              <line x1={pad.left} x2={width - pad.right} y1={yS(tv)} y2={yS(tv)} stroke="#f1f5f9" strokeWidth={1} />
              <text x={pad.left - 10} y={yS(tv) + 4} textAnchor="end" className="fill-slate-400 font-mono text-[10px]">
                {(tv * 10000).toFixed(0)}
              </text>
            </g>
          ))}

          <path d={bandPath((d) => d.fr, () => 0)} fill="rgba(51, 65, 85, 0.72)" />
          <path d={bandPath((d) => d.fr + d.fm, (d) => d.fr)} fill="rgba(148, 163, 184, 0.75)" />
          <path d={bandPath((d) => d.tot, (d) => d.fr + d.fm)} fill="rgba(37, 99, 235, 0.65)" />

          {series.map((d) => (
            <text key={d.aoa} x={xS(d.aoa)} y={height - pad.bottom + 18} textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
              {d.aoa.toFixed(0)}°
            </text>
          ))}

          <text x={pad.left + plotW / 2} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[11px]">
            Angle of Attack (deg) · Y-axis in drag counts
          </text>
        </svg>
      </div>
    </div>
  );
}
