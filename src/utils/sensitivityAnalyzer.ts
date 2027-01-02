/**
 * Automated ±5% One-At-A-Time (OAT) central perturbation sensitivity engine.
 * Ranks design drivers by impact on Peak L/D, Parasite Drag f, CD0, or Wetted Area.
 */

import type { ParsedVsp3Model } from '../types/vsp3';
import { analyzeVsp3Model, type FlightCondition } from './vsp3Analyzer';
import { applyWhatIfToModel, DEFAULT_WHAT_IF_PARAMS, type WhatIfParams } from './vsp3Mutator';

export type SensitivityTargetKey = 'peak_lod' | 'f_m2' | 'cd0_counts' | 'swet_m2';

export interface SensitivityTargetMeta {
  key: SensitivityTargetKey;
  label: string;
  unit: string;
  decimals: number;
}

export const SENSITIVITY_TARGETS: SensitivityTargetMeta[] = [
  { key: 'peak_lod', label: 'Peak L/D', unit: '', decimals: 2 },
  { key: 'f_m2', label: 'Parasite Drag f', unit: 'm²', decimals: 3 },
  { key: 'cd0_counts', label: 'CD0 (counts)', unit: 'cts', decimals: 1 },
  { key: 'swet_m2', label: 'Wetted Area Swet', unit: 'm²', decimals: 1 },
];

export interface SensitivityDriverRow {
  id: string;
  label: string;
  perturbationLabel: string;
  lowVal: number;
  highVal: number;
  lowDeltaPct: number;
  highDeltaPct: number;
  swingPct: number;
}

export interface SensitivityResult {
  target: SensitivityTargetMeta;
  baselineVal: number;
  drivers: SensitivityDriverRow[];
}

function readTargetValue(model: ParsedVsp3Model, fc: FlightCondition, key: SensitivityTargetKey): number {
  const res = analyzeVsp3Model(model, fc);
  if (key === 'peak_lod') return res.peakLod?.lod ?? 0;
  if (key === 'f_m2') return res.variant.parasite_drag.totals.f_m2;
  if (key === 'cd0_counts') return res.variant.parasite_drag.totals.cd0_form * 10000;
  return res.variant.comp_geom.totals.wet_area_m2;
}

interface DriverSpec {
  id: string;
  label: string;
  perturbationLabel: string;
  present: (m: ParsedVsp3Model) => boolean;
  low: Partial<WhatIfParams>;
  high: Partial<WhatIfParams>;
}

const DRIVER_SPECS: DriverSpec[] = [
  {
    id: 'wingSpan',
    label: 'Wing Span',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'wing'),
    low: { wingSpanScale: 0.95 },
    high: { wingSpanScale: 1.05 },
  },
  {
    id: 'wingTaper',
    label: 'Wing Tip Taper',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'wing'),
    low: { wingTaperScale: 0.95 },
    high: { wingTaperScale: 1.05 },
  },
  {
    id: 'wingThick',
    label: 'Wing Thickness (t/c)',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'wing'),
    low: { wingThicknessScale: 0.95 },
    high: { wingThicknessScale: 1.05 },
  },
  {
    id: 'wingSweep',
    label: 'Wing Sweep',
    perturbationLabel: '±2°',
    present: (m) => m.geoms.some((g) => g.role === 'wing'),
    low: { wingSweepDeltaDeg: -2 },
    high: { wingSweepDeltaDeg: 2 },
  },
  {
    id: 'fuseLen',
    label: 'Fuselage Length',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'fuselage'),
    low: { fuselageLengthScale: 0.95 },
    high: { fuselageLengthScale: 1.05 },
  },
  {
    id: 'fuseWidth',
    label: 'Fuselage Diameter',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'fuselage'),
    low: { fuselageWidthScale: 0.95 },
    high: { fuselageWidthScale: 1.05 },
  },
  {
    id: 'fairing',
    label: 'Fairing / Tank Size',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'fairing' || g.role === 'cryo_tank'),
    low: { fairingScale: 0.95 },
    high: { fairingScale: 1.05 },
  },
  {
    id: 'nacelle',
    label: 'Nacelle / Pod Size',
    perturbationLabel: '±5%',
    present: (m) => m.geoms.some((g) => g.role === 'nacelle'),
    low: { podScale: 0.95 },
    high: { podScale: 1.05 },
  },
];

export function computeSensitivityTornado(
  model: ParsedVsp3Model,
  fc: FlightCondition,
  targetKey: SensitivityTargetKey
): SensitivityResult {
  const target = SENSITIVITY_TARGETS.find((t) => t.key === targetKey) ?? SENSITIVITY_TARGETS[0];
  const baselineVal = readTargetValue(model, fc, targetKey);
  const denom = Math.max(1e-6, Math.abs(baselineVal));

  const drivers: SensitivityDriverRow[] = [];
  for (const spec of DRIVER_SPECS) {
    if (!spec.present(model)) continue;
    const lowVal = readTargetValue(
      applyWhatIfToModel(model, { ...DEFAULT_WHAT_IF_PARAMS, ...spec.low }),
      fc,
      targetKey
    );
    const highVal = readTargetValue(
      applyWhatIfToModel(model, { ...DEFAULT_WHAT_IF_PARAMS, ...spec.high }),
      fc,
      targetKey
    );
    const lowDeltaPct = ((lowVal - baselineVal) / denom) * 100;
    const highDeltaPct = ((highVal - baselineVal) / denom) * 100;
    const swingPct = Math.abs(highDeltaPct - lowDeltaPct);
    drivers.push({
      id: spec.id,
      label: spec.label,
      perturbationLabel: spec.perturbationLabel,
      lowVal,
      highVal,
      lowDeltaPct,
      highDeltaPct,
      swingPct,
    });
  }

  drivers.sort((a, b) => b.swingPct - a.swingPct);
  return { target, baselineVal, drivers };
}
