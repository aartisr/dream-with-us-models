/**
 * Multi-model Trade-Study Matrix & exact Pareto Frontier dominance engine.
 * Supports mixed minimize/maximize axes, ties, and CSV export.
 */

export type TradeMetricKey =
  | 'f_m2'
  | 'cd0_counts'
  | 'swet_m2'
  | 'wet_vol_m3'
  | 'span_m'
  | 'length_m'
  | 'lod_2deg'
  | 'peak_lod'
  | 'ar';

export interface TradeMetricMeta {
  key: TradeMetricKey;
  label: string;
  shortLabel: string;
  unit: string;
  goal: 'min' | 'max';
  decimals: number;
}

export const TRADE_METRICS: TradeMetricMeta[] = [
  { key: 'f_m2', label: 'Parasite Drag Area f', shortLabel: 'Drag f', unit: 'm²', goal: 'min', decimals: 3 },
  { key: 'cd0_counts', label: 'Zero-Lift Drag CD0', shortLabel: 'CD0', unit: 'cts', goal: 'min', decimals: 1 },
  { key: 'swet_m2', label: 'Wetted Area Swet', shortLabel: 'Swet', unit: 'm²', goal: 'min', decimals: 1 },
  { key: 'wet_vol_m3', label: 'Wet Volume', shortLabel: 'Volume', unit: 'm³', goal: 'max', decimals: 1 },
  { key: 'span_m', label: 'Wingspan', shortLabel: 'Span', unit: 'm', goal: 'min', decimals: 2 },
  { key: 'length_m', label: 'Length', shortLabel: 'Length', unit: 'm', goal: 'min', decimals: 2 },
  { key: 'lod_2deg', label: 'Cruise L/D @ 2°', shortLabel: 'L/D @ 2°', unit: '', goal: 'max', decimals: 2 },
  { key: 'peak_lod', label: 'Peak L/D', shortLabel: 'Peak L/D', unit: '', goal: 'max', decimals: 2 },
  { key: 'ar', label: 'Aspect Ratio (AR)', shortLabel: 'AR', unit: '', goal: 'max', decimals: 2 },
];

export interface TradeStudyModelRow {
  id: string;
  label: string;
  origin: 'archive' | 'overlay' | 'estimate';
  metrics: Partial<Record<TradeMetricKey, number>>;
}

export interface ParetoEvaluatedPoint {
  row: TradeStudyModelRow;
  x: number;
  y: number;
  optimal: boolean;
}

export interface ParetoResult {
  points: ParetoEvaluatedPoint[];
  frontier: ParetoEvaluatedPoint[];
  xMeta: TradeMetricMeta;
  yMeta: TradeMetricMeta;
}

export function getTradeMetricMeta(key: TradeMetricKey): TradeMetricMeta {
  return TRADE_METRICS.find((m) => m.key === key) ?? TRADE_METRICS[0];
}

function isStrictlyBetter(valA: number, valB: number, goal: 'min' | 'max'): boolean {
  return goal === 'min' ? valA < valB - 1e-9 : valA > valB + 1e-9;
}

function isAtLeastAsGood(valA: number, valB: number, goal: 'min' | 'max'): boolean {
  return goal === 'min' ? valA <= valB + 1e-9 : valA >= valB - 1e-9;
}

export function computeParetoFrontier(
  rows: TradeStudyModelRow[],
  xKey: TradeMetricKey,
  yKey: TradeMetricKey
): ParetoResult {
  const xMeta = getTradeMetricMeta(xKey);
  const yMeta = getTradeMetricMeta(yKey);

  const valid = rows
    .map((row) => {
      const x = row.metrics[xKey];
      const y = row.metrics[yKey];
      if (typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y)) {
        return null;
      }
      return { row, x, y, optimal: true };
    })
    .filter((v): v is ParetoEvaluatedPoint => v !== null);

  for (let i = 0; i < valid.length; i++) {
    const a = valid[i];
    for (let j = 0; j < valid.length; j++) {
      if (i === j) continue;
      const b = valid[j];
      const bCoversA =
        isAtLeastAsGood(b.x, a.x, xMeta.goal) && isAtLeastAsGood(b.y, a.y, yMeta.goal);
      const bStrictly =
        isStrictlyBetter(b.x, a.x, xMeta.goal) || isStrictlyBetter(b.y, a.y, yMeta.goal);
      if (bCoversA && bStrictly) {
        a.optimal = false;
        break;
      }
    }
  }

  const frontier = valid
    .filter((p) => p.optimal)
    .sort((a, b) => (xMeta.goal === 'min' ? a.x - b.x : b.x - a.x));

  return { points: valid, frontier, xMeta, yMeta };
}

export function exportTradeStudyCsv(rows: TradeStudyModelRow[]): void {
  const headers = ['Model', 'Origin', ...TRADE_METRICS.map((m) => (m.unit ? `${m.shortLabel} (${m.unit})` : m.shortLabel))];
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        `"${r.label.replace(/"/g, '""')}"`,
        r.origin,
        ...TRADE_METRICS.map((m) => {
          const v = r.metrics[m.key];
          return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(m.decimals) : '';
        }),
      ].join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'openvsp_trade_study_matrix.csv';
  a.click();
  URL.revokeObjectURL(url);
}
