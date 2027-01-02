import { useUnits } from '../context/UnitContext';
import type { CgEnvelopeResult } from '../utils/cgEnvelope';
import { convMassTonnes, unitMassLarge } from '../utils/units';

interface CgEnvelopeChartProps {
  envelope: CgEnvelopeResult;
}

export function CgEnvelopeChart({ envelope }: CgEnvelopeChartProps) {
  const { units } = useUnits();
  const massUnit = unitMassLarge(units);

  const width = 560;
  const height = 220;
  const pad = { top: 20, right: 20, bottom: 38, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xVals = [
    envelope.fwdLimitPctMac,
    envelope.aftLimitPctMac,
    envelope.minCgPctMac,
    envelope.maxCgPctMac,
  ];
  const minX = Math.floor(Math.min(...xVals) - 6);
  const maxX = Math.ceil(Math.max(...xVals) + 6);
  const spanX = Math.max(10, maxX - minX);

  const masses = envelope.points.map((p) => convMassTonnes(p.massTonnes, units));
  const minY = Math.max(0, Math.floor(Math.min(...masses) * 0.9));
  const maxY = Math.ceil(Math.max(...masses) * 1.08);
  const spanY = Math.max(1, maxY - minY);

  const xPos = (cg: number) => pad.left + ((cg - minX) / spanX) * plotW;
  const yPos = (m: number) => pad.top + ((maxY - m) / spanY) * plotH;

  const polyPoints = envelope.points
    .map((p) => `${xPos(p.cgPctMac).toFixed(1)},${yPos(convMassTonnes(p.massTonnes, units)).toFixed(1)}`)
    .join(' ');

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * spanX);
  const yTicks = [0, 0.5, 1].map((t) => minY + t * spanY);

  const statusBad = envelope.exceedsFwd || envelope.exceedsAft;

  return (
    <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-900">CG Travel Envelope (&ldquo;Potato Chart&rdquo;)</div>
          <div className="text-[11px] text-slate-500">
            Loading &amp; burn-off loop across OEW, fwd/aft payload, full fuel, mid-cruise, and reserve.
          </div>
        </div>
        <span
          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
            statusBad ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          }`}
        >
          {statusBad ? 'Excursion Flagged' : 'Within 5–22% SM Band'}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="CG travel envelope chart">
        {/* Shaded allowable band */}
        <rect
          x={xPos(envelope.fwdLimitPctMac)}
          y={pad.top}
          width={Math.max(2, xPos(envelope.aftLimitPctMac) - xPos(envelope.fwdLimitPctMac))}
          height={plotH}
          fill="#ecfdf5"
          opacity={0.75}
        />

        {yTicks.map((t, i) => (
          <g key={`y-${i}`}>
            <line x1={pad.left} x2={width - pad.right} y1={yPos(t)} y2={yPos(t)} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 7} y={yPos(t) + 3.5} textAnchor="end" className="fill-slate-500 text-[9.5px] font-mono">
              {t.toFixed(0)}
            </text>
          </g>
        ))}

        {xTicks.map((t, i) => (
          <g key={`x-${i}`}>
            <line x1={xPos(t)} x2={xPos(t)} y1={pad.top} y2={pad.top + plotH} stroke="#f1f5f9" />
            <text x={xPos(t)} y={pad.top + plotH + 14} textAnchor="middle" className="fill-slate-500 text-[9.5px] font-mono">
              {t.toFixed(0)}%
            </text>
          </g>
        ))}

        {/* Limit lines */}
        <line
          x1={xPos(envelope.fwdLimitPctMac)}
          x2={xPos(envelope.fwdLimitPctMac)}
          y1={pad.top}
          y2={pad.top + plotH}
          stroke="#059669"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <line
          x1={xPos(envelope.aftLimitPctMac)}
          x2={xPos(envelope.aftLimitPctMac)}
          y1={pad.top}
          y2={pad.top + plotH}
          stroke="#dc2626"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <text x={xPos(envelope.fwdLimitPctMac) + 3} y={pad.top + 11} className="fill-emerald-700 text-[9px] font-medium">
          Fwd ({envelope.fwdLimitPctMac.toFixed(0)}%)
        </text>
        <text x={xPos(envelope.aftLimitPctMac) - 3} y={pad.top + 11} textAnchor="end" className="fill-red-700 text-[9px] font-medium">
          Aft ({envelope.aftLimitPctMac.toFixed(0)}%)
        </text>

        {/* Loading loop polygon */}
        <polygon points={polyPoints} fill="#2563eb" fillOpacity={0.1} stroke="#1d4ed8" strokeWidth={1.8} />

        {envelope.points.map((p, i) => {
          const cx = xPos(p.cgPctMac);
          const cy = yPos(convMassTonnes(p.massTonnes, units));
          const isOut = p.cgPctMac < envelope.fwdLimitPctMac || p.cgPctMac > envelope.aftLimitPctMac;
          return (
            <g key={`${p.label}-${i}`}>
              <circle cx={cx} cy={cy} r={3.5} fill={isOut ? '#dc2626' : '#1d4ed8'} stroke="#fff" strokeWidth={1}>
                <title>{`${p.label}: ${p.cgPctMac.toFixed(1)}% MAC · ${convMassTonnes(p.massTonnes, units).toFixed(1)} ${massUnit} · SM ${p.staticMarginPct.toFixed(1)}%`}</title>
              </circle>
            </g>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-600 text-[10px]">
          Center of Gravity (% MAC)
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          className="fill-slate-600 text-[10px]"
        >
          Mass ({massUnit})
        </text>
      </svg>
    </div>
  );
}
