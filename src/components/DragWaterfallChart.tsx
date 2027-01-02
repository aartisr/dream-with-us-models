import { useMemo, useState } from 'react';
import { useUnits } from '../context/UnitContext';
import type { ModelVariantData } from '../types/aero';
import { buildDragWaterfall, type WaterfallMetric } from '../utils/dragWaterfall';
import { convArea, unitArea } from '../utils/units';

interface DragWaterfallChartProps {
  baseVariant: ModelVariantData;
  baseLabel: string;
  targetVariant: ModelVariantData;
  targetLabel: string;
}

export function DragWaterfallChart({
  baseVariant,
  baseLabel,
  targetVariant,
  targetLabel,
}: DragWaterfallChartProps) {
  const { units } = useUnits();
  const [metric, setMetric] = useState<WaterfallMetric>('f_m2');

  const data = useMemo(
    () => buildDragWaterfall(baseVariant, targetVariant, metric, 7),
    [baseVariant, targetVariant, metric]
  );

  const areaUnit = unitArea(units);
  const toDisp = (valM2: number) => convArea(valM2, units);
  const fmt = (valM2: number) => {
    const d = toDisp(valM2);
    return metric === 'f_m2' ? d.toFixed(units === 'imperial' ? 2 : 3) : d.toFixed(1);
  };
  const fmtSigned = (valM2: number) => {
    const s = valM2 >= 0 ? '+' : '';
    return `${s}${fmt(valM2)}`;
  };

  const width = 760;
  const height = 270;
  const pad = { top: 28, right: 20, bottom: 68, left: 58 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = data.steps.flatMap((s) => [s.start, s.end, 0]);
  const maxVal = Math.max(0.1, ...allVals) * 1.12;
  const minVal = Math.min(0, ...allVals);
  const spanY = Math.max(0.1, maxVal - minVal);
  const yPos = (v: number) => pad.top + ((maxVal - v) / spanY) * plotH;

  const n = Math.max(1, data.steps.length);
  const slotW = plotW / n;
  const barW = Math.min(54, slotW * 0.62);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + t * spanY);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-medium text-slate-900">
            Component Delta Waterfall: {baseLabel} → {targetLabel}
          </div>
          <div className="text-[11px] text-slate-500">
            Net change:{' '}
            <span
              className={`font-mono font-semibold ${
                data.netDelta > 0.001
                  ? 'text-amber-700'
                  : data.netDelta < -0.001
                    ? 'text-emerald-700'
                    : 'text-slate-700'
              }`}
            >
              {fmtSigned(data.netDelta)} {areaUnit} ({data.netDeltaPct >= 0 ? '+' : ''}
              {data.netDeltaPct.toFixed(2)}%)
            </span>
          </div>
        </div>

        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setMetric('f_m2')}
            className={`rounded px-2.5 py-1 transition-colors ${
              metric === 'f_m2' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Parasite Drag f
          </button>
          <button
            type="button"
            onClick={() => setMetric('swet_m2')}
            className={`rounded px-2.5 py-1 transition-colors ${
              metric === 'swet_m2' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Wetted Area Swet
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-md border border-slate-200 bg-white p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[540px] h-auto" role="img" aria-label="Component drag delta waterfall chart">
          {ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={yPos(t)}
                y2={yPos(t)}
                stroke="#e2e8f0"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={pad.left - 8}
                y={yPos(t) + 3.5}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {metric === 'f_m2' ? toDisp(t).toFixed(1) : toDisp(t).toFixed(0)}
              </text>
            </g>
          ))}

          {data.steps.map((step, idx) => {
            const cx = pad.left + idx * slotW + slotW / 2;
            const x = cx - barW / 2;
            const yTop = yPos(Math.max(step.start, step.end));
            const yBot = yPos(Math.min(step.start, step.end));
            const h = Math.max(2, yBot - yTop);
            const fill =
              step.kind === 'total_start'
                ? '#475569'
                : step.kind === 'total_end'
                  ? '#1d4ed8'
                  : step.kind === 'increase'
                    ? '#d97706'
                    : '#059669';

            const nextStep = data.steps[idx + 1];
            const labelText =
              step.name === 'Baseline'
                ? baseLabel
                : step.name === 'Target'
                  ? targetLabel
                  : step.name.replace(/_/g, ' ');
            const shortLabel = labelText.length > 14 ? `${labelText.slice(0, 13)}…` : labelText;

            return (
              <g key={`${step.name}-${idx}`}>
                {nextStep && nextStep.kind !== 'total_end' && (
                  <line
                    x1={x + barW}
                    x2={pad.left + (idx + 1) * slotW + slotW / 2 - barW / 2}
                    y1={yPos(step.end)}
                    y2={yPos(step.end)}
                    stroke="#94a3b8"
                    strokeDasharray="2 2"
                  />
                )}
                <rect x={x} y={yTop} width={barW} height={h} rx={2} fill={fill} opacity={0.92}>
                  <title>{`${step.name}: ${
                    step.kind.startsWith('total') ? fmt(step.end) : fmtSigned(step.delta)
                  } ${areaUnit}`}</title>
                </rect>
                <text
                  x={cx}
                  y={Math.max(12, yTop - 5)}
                  textAnchor="middle"
                  className="fill-slate-700 text-[9.5px] font-mono font-medium"
                >
                  {step.kind.startsWith('total') ? fmt(step.end) : fmtSigned(step.delta)}
                </text>
                <text
                  x={cx}
                  y={height - pad.bottom + 14}
                  textAnchor="end"
                  transform={`rotate(-28 ${cx} ${height - pad.bottom + 14})`}
                  className="fill-slate-600 text-[9.5px]"
                >
                  {shortLabel}
                </text>
              </g>
            );
          })}

          <text
            x={14}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
            className="fill-slate-500 text-[10px]"
          >
            {metric === 'f_m2' ? `f (${areaUnit})` : `Swet (${areaUnit})`}
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-slate-600" /> Baseline
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" /> Drag / Area Added
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Drag / Area Saved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" /> Target
        </span>
      </div>
    </div>
  );
}
