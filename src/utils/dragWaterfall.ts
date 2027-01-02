/**
 * Computes an A-vs-B component-level waterfall breakdown for parasite drag area (f)
 * or wetted area (Swet), safely aggregating duplicate symmetric component rows.
 */

import type { ModelVariantData } from '../types/aero';

export type WaterfallMetric = 'f_m2' | 'swet_m2';

export interface WaterfallStep {
  name: string;
  baseVal: number;
  targetVal: number;
  delta: number;
  start: number;
  end: number;
  kind: 'total_start' | 'increase' | 'decrease' | 'total_end';
}

export interface WaterfallResult {
  metric: WaterfallMetric;
  baseTotal: number;
  targetTotal: number;
  netDelta: number;
  netDeltaPct: number;
  steps: WaterfallStep[];
}

function aggregateMetric(variant: ModelVariantData, metric: WaterfallMetric): Map<string, number> {
  const map = new Map<string, number>();
  if (metric === 'f_m2') {
    for (const c of variant.parasite_drag.components) {
      map.set(c.name, (map.get(c.name) ?? 0) + c.f_m2);
    }
  } else {
    for (const c of variant.comp_geom.components) {
      map.set(c.name, (map.get(c.name) ?? 0) + c.wet_area_m2);
    }
  }
  return map;
}

export function buildDragWaterfall(
  baseVariant: ModelVariantData,
  targetVariant: ModelVariantData,
  metric: WaterfallMetric = 'f_m2',
  maxCategories = 8
): WaterfallResult {
  const baseMap = aggregateMetric(baseVariant, metric);
  const targetMap = aggregateMetric(targetVariant, metric);

  const baseTotal =
    metric === 'f_m2'
      ? baseVariant.parasite_drag.totals.f_m2
      : baseVariant.comp_geom.totals.wet_area_m2;
  const targetTotal =
    metric === 'f_m2'
      ? targetVariant.parasite_drag.totals.f_m2
      : targetVariant.comp_geom.totals.wet_area_m2;

  const allNames = Array.from(new Set([...baseMap.keys(), ...targetMap.keys()]));
  const rawDeltas = allNames
    .map((name) => {
      const b = baseMap.get(name) ?? 0;
      const t = targetMap.get(name) ?? 0;
      return { name, baseVal: b, targetVal: t, delta: t - b };
    })
    .filter((d) => Math.abs(d.delta) > 1e-4)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const kept = rawDeltas.slice(0, maxCategories);
  const overflow = rawDeltas.slice(maxCategories);
  if (overflow.length > 0) {
    const sumB = overflow.reduce((s, d) => s + d.baseVal, 0);
    const sumT = overflow.reduce((s, d) => s + d.targetVal, 0);
    const sumD = overflow.reduce((s, d) => s + d.delta, 0);
    if (Math.abs(sumD) > 1e-4) {
      kept.push({ name: `Other (${overflow.length})`, baseVal: sumB, targetVal: sumT, delta: sumD });
    }
  }

  const steps: WaterfallStep[] = [
    {
      name: 'Baseline',
      baseVal: baseTotal,
      targetVal: baseTotal,
      delta: baseTotal,
      start: 0,
      end: baseTotal,
      kind: 'total_start',
    },
  ];

  let running = baseTotal;
  for (const d of kept) {
    const next = running + d.delta;
    steps.push({
      name: d.name,
      baseVal: d.baseVal,
      targetVal: d.targetVal,
      delta: d.delta,
      start: running,
      end: next,
      kind: d.delta >= 0 ? 'increase' : 'decrease',
    });
    running = next;
  }

  steps.push({
    name: 'Target',
    baseVal: targetTotal,
    targetVal: targetTotal,
    delta: targetTotal,
    start: 0,
    end: targetTotal,
    kind: 'total_end',
  });

  const netDelta = targetTotal - baseTotal;
  return {
    metric,
    baseTotal,
    targetTotal,
    netDelta,
    netDeltaPct: Math.abs(baseTotal) > 1e-6 ? (netDelta / baseTotal) * 100 : 0,
    steps,
  };
}
