import { useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  computeParetoFrontier,
  exportTradeStudyCsv,
  TRADE_METRICS,
  type TradeMetricKey,
  type TradeStudyModelRow,
} from '../utils/paretoAnalyzer';

interface TradeStudyModalProps {
  open: boolean;
  onClose: () => void;
  rows: TradeStudyModelRow[];
  activeId: string;
  onSelectModel: (id: string) => void;
}

export function TradeStudyModal({
  open,
  onClose,
  rows,
  activeId,
  onSelectModel,
}: TradeStudyModalProps) {
  const [xKey, setXKey] = useState<TradeMetricKey>('f_m2');
  const [yKey, setYKey] = useState<TradeMetricKey>('wet_vol_m3');
  const [sortKey, setSortKey] = useState<TradeMetricKey>('f_m2');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const pareto = useMemo(
    () => computeParetoFrontier(rows, xKey, yKey),
    [rows, xKey, yKey]
  );

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const va = a.metrics[sortKey];
      const vb = b.metrics[sortKey];
      if (va === undefined && vb === undefined) return 0;
      if (va === undefined) return 1;
      if (vb === undefined) return -1;
      return sortAsc ? va - vb : vb - va;
    });
    return copy;
  }, [rows, sortKey, sortAsc]);

  if (!open) return null;

  // SVG Scatter geometry
  const W = 680;
  const H = 300;
  const padL = 62;
  const padR = 26;
  const padT = 22;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xs = pareto.points.map((p) => p.x);
  const ys = pareto.points.map((p) => p.y);
  const xMinRaw = xs.length ? Math.min(...xs) : 0;
  const xMaxRaw = xs.length ? Math.max(...xs) : 1;
  const yMinRaw = ys.length ? Math.min(...ys) : 0;
  const yMaxRaw = ys.length ? Math.max(...ys) : 1;
  const xSpan = Math.max(1e-6, xMaxRaw - xMinRaw);
  const ySpan = Math.max(1e-6, yMaxRaw - yMinRaw);
  const xMin = xMinRaw - xSpan * 0.12;
  const xMax = xMaxRaw + xSpan * 0.12;
  const yMin = yMinRaw - ySpan * 0.14;
  const yMax = yMaxRaw + ySpan * 0.14;

  const sx = (v: number) => padL + ((v - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;
  const sy = (v: number) => padT + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const frontierPath = pareto.frontier
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`)
    .join(' ');

  const hovered = pareto.points.find((p) => p.row.id === hoveredId) ?? null;

  const handleSort = (key: TradeMetricKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      const meta = TRADE_METRICS.find((m) => m.key === key);
      setSortKey(key);
      setSortAsc(meta?.goal === 'min');
    }
  };

  const visibleCols: TradeMetricKey[] = ['f_m2', 'swet_m2', 'wet_vol_m3', 'span_m', 'lod_2deg', 'peak_lod'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Multi-model trade study and Pareto frontier"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Trade-Study Matrix &amp; Pareto Frontier
            </h2>
            <p className="text-xs text-slate-500">
              {pareto.frontier.length} Pareto-optimal of {pareto.points.length} plotted model(s) · Click a point to inspect
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportTradeStudyCsv(rows)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trade study modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Axis Pickers */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-slate-600">
                <span className="font-medium">X-Axis</span>
                <select
                  value={xKey}
                  onChange={(e) => setXKey(e.target.value as TradeMetricKey)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
                >
                  {TRADE_METRICS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label} ({m.goal})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-slate-600">
                <span className="font-medium">Y-Axis</span>
                <select
                  value={yKey}
                  onChange={(e) => setYKey(e.target.value as TradeMetricKey)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
                >
                  {TRADE_METRICS.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.label} ({m.goal})
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                Pareto-optimal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                Dominated
              </span>
            </div>
          </div>

          {/* Pareto Scatter SVG */}
          <div className="relative rounded-xl border border-slate-200 bg-slate-50/50 p-3">
            {pareto.points.length < 2 ? (
              <div className="py-14 text-center text-xs text-slate-500">
                At least 2 models with valid data for both axes are required to plot the Pareto frontier.
              </div>
            ) : (
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const gx = padL + f * plotW;
                  const gy = padT + f * plotH;
                  const xVal = xMin + f * (xMax - xMin);
                  const yVal = yMax - f * (yMax - yMin);
                  return (
                    <g key={f}>
                      <line x1={gx} y1={padT} x2={gx} y2={padT + plotH} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <line x1={padL} y1={gy} x2={padL + plotW} y2={gy} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x={gx} y={H - 22} textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
                        {xVal.toFixed(pareto.xMeta.decimals)}
                      </text>
                      <text x={padL - 8} y={gy + 3} textAnchor="end" className="fill-slate-400 font-mono text-[10px]">
                        {yVal.toFixed(pareto.yMeta.decimals)}
                      </text>
                    </g>
                  );
                })}
                {/* Axes labels */}
                <text x={padL + plotW / 2} y={H - 5} textAnchor="middle" className="fill-slate-600 text-[11px] font-medium">
                  {pareto.xMeta.label} ({pareto.xMeta.goal === 'min' ? 'lower is better' : 'higher is better'})
                </text>
                <text
                  x={14}
                  y={padT + plotH / 2}
                  textAnchor="middle"
                  transform={`rotate(-90 14 ${padT + plotH / 2})`}
                  className="fill-slate-600 text-[11px] font-medium"
                >
                  {pareto.yMeta.shortLabel} ({pareto.yMeta.goal === 'min' ? 'min' : 'max'})
                </text>

                {/* Frontier Line */}
                {pareto.frontier.length >= 2 && (
                  <path
                    d={frontierPath}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={2}
                    strokeDasharray="6 4"
                  />
                )}

                {/* Points */}
                {pareto.points.map((pt) => {
                  const cx = sx(pt.x);
                  const cy = sy(pt.y);
                  const isActive = pt.row.id === activeId;
                  return (
                    <g
                      key={pt.row.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredId(pt.row.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => {
                        onSelectModel(pt.row.id);
                        onClose();
                      }}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={pt.optimal ? 7 : 5.5}
                        fill={pt.optimal ? '#2563eb' : '#cbd5e1'}
                        stroke={isActive ? '#0f172a' : '#ffffff'}
                        strokeWidth={isActive ? 2.5 : 1.5}
                      />
                      <text
                        x={cx + 9}
                        y={cy + 3}
                        className="fill-slate-700 text-[10px] font-medium"
                      >
                        {pt.row.label.length > 20 ? `${pt.row.label.slice(0, 18)}…` : pt.row.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
            {hovered && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-mono tabular-nums text-slate-700">
                <span className="font-sans font-semibold text-slate-900">
                  {hovered.row.label}{' '}
                  <span className="font-normal text-slate-400">({hovered.row.origin})</span>
                </span>
                <span>
                  {pareto.xMeta.shortLabel}: {hovered.x.toFixed(pareto.xMeta.decimals)} {pareto.xMeta.unit} ·{' '}
                  {pareto.yMeta.shortLabel}: {hovered.y.toFixed(pareto.yMeta.decimals)} {pareto.yMeta.unit} ·{' '}
                  <span className={hovered.optimal ? 'text-blue-700 font-semibold' : 'text-slate-500'}>
                    {hovered.optimal ? 'Pareto-optimal' : 'Dominated'}
                  </span>
                </span>
              </div>
            )}
          </div>

          {/* Sortable Matrix Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-medium text-slate-500">
                <tr>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Origin</th>
                  {visibleCols.map((colKey) => {
                    const meta = TRADE_METRICS.find((m) => m.key === colKey)!;
                    return (
                      <th key={colKey} className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleSort(colKey)}
                          className="hover:text-slate-900 whitespace-nowrap"
                        >
                          {meta.shortLabel}
                          {meta.unit ? ` (${meta.unit})` : ''}
                          {sortKey === colKey ? (sortAsc ? ' ↑' : ' ↓') : ''}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {sortedRows.map((row, idx) => {
                  const pt = pareto.points.find((p) => p.row.id === row.id);
                  return (
                    <tr
                      key={`${row.id}-${idx}`}
                      className={`cursor-pointer hover:bg-slate-50 ${row.id === activeId ? 'bg-blue-50/40' : ''}`}
                      onClick={() => {
                        onSelectModel(row.id);
                        onClose();
                      }}
                    >
                      <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                        {row.label}
                        {pt?.optimal && (
                          <span className="ml-2 text-[10px] font-mono text-blue-600">Pareto</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-500 capitalize">{row.origin}</td>
                      {visibleCols.map((colKey) => {
                        const meta = TRADE_METRICS.find((m) => m.key === colKey)!;
                        const val = row.metrics[colKey];
                        return (
                          <td key={colKey} className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">
                            {typeof val === 'number' && Number.isFinite(val) ? val.toFixed(meta.decimals) : '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
