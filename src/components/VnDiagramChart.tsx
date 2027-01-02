import { useMemo, useState } from 'react';
import { useUnits } from '../context/UnitContext';
import { buildVnEnvelope } from '../utils/flightEnvelope';
import {
  convLength,
  convSpeedMS,
  fmtClimbRate,
  fmtLength,
  fmtMassTonnes,
  fmtSpeed,
  unitSpeed,
} from '../utils/units';

interface VnDiagramChartProps {
  defaultMassTonnes: number;
  wingAreaM2: number;
  cruiseMach: number;
  cruiseAltitudeM: number;
  cruiseLod: number;
}

export function VnDiagramChart({
  defaultMassTonnes,
  wingAreaM2,
  cruiseMach,
  cruiseAltitudeM,
  cruiseLod,
}: VnDiagramChartProps) {
  const { units } = useUnits();
  const [massTonnes, setMassTonnes] = useState(Math.max(1, Math.round(defaultMassTonnes)));
  const [nMaxPos, setNMaxPos] = useState(2.5);
  const [twRatio, setTwRatio] = useState(0.28);

  const env = useMemo(
    () =>
      buildVnEnvelope({
        massTonnes,
        wingAreaM2,
        nMaxPos,
        nMaxNeg: -1.0,
        cruiseMach,
        cruiseAltitudeM,
        cruiseLod,
        thrustToWeight: twRatio,
      }),
    [massTonnes, wingAreaM2, nMaxPos, cruiseMach, cruiseAltitudeM, cruiseLod, twRatio]
  );

  const width = 680;
  const height = 270;
  const pad = { top: 24, right: 24, bottom: 42, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxV = convSpeedMS(env.vDMs * 1.06, units);
  const minN = Math.min(-1.8, env.gustNegAtVC - 0.3);
  const maxN = Math.max(env.nMaxPos + 0.8, env.gustPosAtVC + 0.3);

  const xPos = (vMs: number) => pad.left + (convSpeedMS(vMs, units) / maxV) * plotW;
  const yPos = (n: number) => pad.top + ((maxN - n) / (maxN - minN)) * plotH;

  const posPath = env.curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.vEasMS).toFixed(1)} ${yPos(p.nPos).toFixed(1)}`)
    .join(' ');
  const negPath = env.curve
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.vEasMS).toFixed(1)} ${yPos(p.nNeg).toFixed(1)}`)
    .join(' ');
  const envPoly = [
    ...env.curve.map((p) => `${xPos(p.vEasMS).toFixed(1)},${yPos(p.nPos).toFixed(1)}`),
    ...env.curve
      .slice()
      .reverse()
      .map((p) => `${xPos(p.vEasMS).toFixed(1)},${yPos(p.nNeg).toFixed(1)}`),
  ].join(' ');

  const nTicks = [-1, 0, 1, 2, Math.round(env.nMaxPos * 10) / 10].filter((v) => v >= minN && v <= maxN);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-900">Conceptual V-n Flight Envelope &amp; Climb Ceiling</div>
          <div className="text-[11px] text-slate-500">
            Preliminary FAR Part 25 maneuver &amp; Pratt gust envelope (EAS). Screening estimate only.
          </div>
        </div>
        <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800">
          Screening Estimate
        </span>
      </div>

      {/* Interactive sizing controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Weight</span>
            <span className="font-mono text-slate-900">{fmtMassTonnes(massTonnes, units, 0)}</span>
          </div>
          <input
            type="range"
            min={Math.max(1, Math.round(defaultMassTonnes * 0.45))}
            max={Math.max(2, Math.round(defaultMassTonnes * 1.35))}
            value={massTonnes}
            onChange={(e) => setMassTonnes(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Load Limit (+n)</span>
            <span className="font-mono text-slate-900">+{nMaxPos.toFixed(1)} g</span>
          </div>
          <input
            type="range"
            min={2.1}
            max={4.5}
            step={0.1}
            value={nMaxPos}
            onChange={(e) => setNMaxPos(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Thrust / Weight (T/W)</span>
            <span className="font-mono text-slate-900">{twRatio.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={0.14}
            max={0.45}
            step={0.01}
            value={twRatio}
            onChange={(e) => setTwRatio(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
      </div>

      <div className="w-full overflow-x-auto rounded-md border border-slate-200 bg-white p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[520px] h-auto" role="img" aria-label="V-n flight envelope diagram">
          {nTicks.map((n, i) => (
            <g key={i}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={yPos(n)}
                y2={yPos(n)}
                stroke={n === 0 ? '#94a3b8' : '#e2e8f0'}
                strokeDasharray={n === 0 ? undefined : '3 3'}
              />
              <text x={pad.left - 8} y={yPos(n) + 3.5} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                {n > 0 ? `+${n}` : n}g
              </text>
            </g>
          ))}

          {/* Maneuver envelope */}
          <polygon points={envPoly} fill="#2563eb" fillOpacity={0.09} />
          <path d={posPath} fill="none" stroke="#1d4ed8" strokeWidth={2} />
          <path d={negPath} fill="none" stroke="#1d4ed8" strokeWidth={2} />
          <line
            x1={xPos(env.vDMs)}
            x2={xPos(env.vDMs)}
            y1={yPos(env.nMaxPos)}
            y2={yPos(env.nMaxNeg)}
            stroke="#1d4ed8"
            strokeWidth={2}
          />

          {/* Gust envelope dashed */}
          <line
            x1={xPos(0)}
            y1={yPos(1)}
            x2={xPos(env.vCMs)}
            y2={yPos(env.gustPosAtVC)}
            stroke="#d97706"
            strokeDasharray="4 3"
            strokeWidth={1.5}
          />
          <line
            x1={xPos(env.vCMs)}
            y1={yPos(env.gustPosAtVC)}
            x2={xPos(env.vDMs)}
            y2={yPos(env.gustPosAtVD)}
            stroke="#d97706"
            strokeDasharray="4 3"
            strokeWidth={1.5}
          />
          <line
            x1={xPos(0)}
            y1={yPos(1)}
            x2={xPos(env.vCMs)}
            y2={yPos(env.gustNegAtVC)}
            stroke="#d97706"
            strokeDasharray="4 3"
            strokeWidth={1.5}
          />
          <line
            x1={xPos(env.vCMs)}
            y1={yPos(env.gustNegAtVC)}
            x2={xPos(env.vDMs)}
            y2={yPos(env.gustNegAtVD)}
            stroke="#d97706"
            strokeDasharray="4 3"
            strokeWidth={1.5}
          />

          {/* Key speed markers */}
          {[
            { label: 'VS1', v: env.vStall1gMS, color: '#475569' },
            { label: 'VA', v: env.vAMs, color: '#0f766e' },
            { label: 'VC', v: env.vCMs, color: '#1d4ed8' },
            { label: 'VD', v: env.vDMs, color: '#dc2626' },
          ].map((m) => (
            <g key={m.label}>
              <line
                x1={xPos(m.v)}
                x2={xPos(m.v)}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke={m.color}
                strokeDasharray="2 3"
                opacity={0.55}
              />
              <text x={xPos(m.v)} y={pad.top - 6} textAnchor="middle" fill={m.color} className="text-[9.5px] font-mono font-semibold">
                {m.label}
              </text>
              <text x={xPos(m.v)} y={pad.top + plotH + 14} textAnchor="middle" className="fill-slate-500 text-[9.5px] font-mono">
                {convSpeedMS(m.v, units).toFixed(0)}
              </text>
            </g>
          ))}

          <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-600 text-[10px]">
            Equivalent Airspeed ({unitSpeed(units)})
          </text>
          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
            className="fill-slate-600 text-[10px]"
          >
            Load Factor (n)
          </text>
        </svg>
      </div>

      {/* KPI summary row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <div className="rounded-md border border-slate-200 bg-white p-2.5">
          <div className="text-[11px] text-slate-500">1g Stall (VS1)</div>
          <div className="font-mono font-semibold text-slate-900 mt-0.5">{fmtSpeed(env.vStall1gMS, units, 0)}</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-2.5">
          <div className="text-[11px] text-slate-500">Maneuver / Dive (VA / VD)</div>
          <div className="font-mono font-semibold text-slate-900 mt-0.5">
            {convSpeedMS(env.vAMs, units).toFixed(0)} / {convSpeedMS(env.vDMs, units).toFixed(0)} {unitSpeed(units)}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-2.5">
          <div className="text-[11px] text-slate-500">Est. Climb Rate</div>
          <div className="font-mono font-semibold text-slate-900 mt-0.5">{fmtClimbRate(env.estInitialClimbMS, units)}</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-2.5">
          <div className="text-[11px] text-slate-500">Est. Service Ceiling</div>
          <div className="font-mono font-semibold text-slate-900 mt-0.5">
            {units === 'imperial'
              ? `FL${Math.round(convLength(env.estServiceCeilingM, units) / 100)}`
              : fmtLength(env.estServiceCeilingM, units, 0)}
          </div>
        </div>
      </div>
    </div>
  );
}
