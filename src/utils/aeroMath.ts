/**
 * Pure formatting and aerodynamic delta utilities.
 */

import type { PolarPoint } from '../types/aero';

export function formatMetric(val: number, decimals = 2): string {
  if (!Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDeltaPct(baseline: number, concept: number): string {
  if (!Number.isFinite(baseline) || !Number.isFinite(concept) || baseline === 0) {
    return '—';
  }
  const pct = ((concept - baseline) / baseline) * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function findPolarAtAoA(
  polar: readonly PolarPoint[],
  targetAoA: number,
  tolerance = 0.05
): PolarPoint | undefined {
  return polar.find((pt) => Math.abs(pt.aoa_deg - targetAoA) <= tolerance) ?? polar[0];
}

export function formatArchitectureLabel(arch: string): string {
  return arch
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
    .join(' ');
}
