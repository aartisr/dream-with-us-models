/**
 * Empirical transonic drag-divergence (M_dd) & wave-drag onset estimator using
 * the classic Korn equation (Mason 1990 form) for swept subsonic/transonic wings.
 *
 * Clearly labeled as an empirical screening estimate — potential VLM solvers omit
 * nonlinear shock wave drag, so this flags transonic drag-rise risk honestly.
 */

import type { ParsedVsp3Model } from '../types/vsp3';

export type AirfoilTechClass = 'supercritical' | 'modern' | 'conventional';

export interface TransonicResult {
  hasWing: boolean;
  cruiseMach: number;
  sweepC4Deg: number;
  avgThicknessRatio: number;
  cruiseCl: number;
  kappaA: number;
  techLabel: string;
  mDd: number;
  mCrit: number;
  marginToMdd: number;
  estWaveDragCounts: number;
  status: 'subcritical' | 'near_onset' | 'wave_drag_rise' | 'unavailable';
  summary: string;
}

const KAPPA_A_MAP: Record<AirfoilTechClass, { kappa: number; label: string }> = {
  supercritical: { kappa: 0.95, label: 'Supercritical (κA = 0.95)' },
  modern: { kappa: 0.90, label: 'Modern Transport (κA = 0.90)' },
  conventional: { kappa: 0.87, label: 'Conventional NACA (κA = 0.87)' },
};

export function estimateTransonicMdd(params: {
  sweepC4Deg: number;
  avgThicknessRatio: number;
  cruiseCl: number;
  cruiseMach: number;
  techClass?: AirfoilTechClass;
}): TransonicResult {
  const techClass = params.techClass ?? 'supercritical';
  const { kappa, label } = KAPPA_A_MAP[techClass];
  const sweepRad = (Math.max(0, Math.min(60, params.sweepC4Deg)) * Math.PI) / 180;
  const cosL = Math.max(0.4, Math.cos(sweepRad));
  const tc = Math.max(0.03, Math.min(0.28, params.avgThicknessRatio));
  const cl = Math.max(0, Math.min(1.5, params.cruiseCl));

  // Korn equation (Lock/Mason): M_dd = κA/cos(Λ) - (t/c)/cos²(Λ) - CL/(10·cos³(Λ))
  const mDd = kappa / cosL - tc / (cosL * cosL) - cl / (10 * cosL * cosL * cosL);
  // Lock's 20-count rule relates critical Mach onset ~0.108 below M_dd
  const mCrit = Math.max(0.3, mDd - 0.108);
  const marginToMdd = mDd - params.cruiseMach;

  // Lock's empirical fourth-power wave-drag rise for M > M_crit
  const dM = params.cruiseMach - mCrit;
  const estWaveDrag = dM > 0 ? 20 * Math.pow(dM, 4) : 0;
  const estWaveDragCounts = estWaveDrag * 10000;

  let status: TransonicResult['status'] = 'subcritical';
  let summary = `Comfortable transonic margin (+${marginToMdd.toFixed(3)} below M_dd).`;
  if (marginToMdd < 0) {
    status = 'wave_drag_rise';
    summary = `Exceeds M_dd by ${Math.abs(marginToMdd).toFixed(3)} — significant shock wave drag expected (omitted by VLM).`;
  } else if (marginToMdd < 0.04) {
    status = 'near_onset';
    summary = `Close to drag-divergence knee (+${marginToMdd.toFixed(3)} margin) — validate with Euler/RANS CFD.`;
  }

  return {
    hasWing: true,
    cruiseMach: params.cruiseMach,
    sweepC4Deg: params.sweepC4Deg,
    avgThicknessRatio: tc,
    cruiseCl: cl,
    kappaA: kappa,
    techLabel: label,
    mDd,
    mCrit,
    marginToMdd,
    estWaveDragCounts,
    status,
    summary,
  };
}

export function estimateTransonicFromModel(
  model: ParsedVsp3Model,
  cruiseMach: number,
  cruiseCl = 0.48,
  techClass: AirfoilTechClass = 'supercritical'
): TransonicResult {
  const wing = model.geoms.find((g) => g.role === 'wing');
  if (!wing || !wing.wingSections || wing.wingSections.length === 0) {
    return {
      hasWing: false,
      cruiseMach,
      sweepC4Deg: 0,
      avgThicknessRatio: 0,
      cruiseCl,
      kappaA: KAPPA_A_MAP[techClass].kappa,
      techLabel: KAPPA_A_MAP[techClass].label,
      mDd: 0,
      mCrit: 0,
      marginToMdd: 0,
      estWaveDragCounts: 0,
      status: 'unavailable',
      summary: 'No main wing sections detected for transonic drag-divergence check.',
    };
  }

  let areaSum = 0;
  let sweepSum = 0;
  let tcSum = 0;
  for (const s of wing.wingSections) {
    const b = Math.max(0.01, s.projectedSpan > 0 ? s.projectedSpan : s.span);
    const a = 0.5 * (s.rootChord + s.tipChord) * b;
    areaSum += a;
    sweepSum += Math.abs(s.sweepDeg) * a;
    tcSum += s.curve.thickChord * a;
  }

  return estimateTransonicMdd({
    sweepC4Deg: areaSum > 0 ? sweepSum / areaSum : 0,
    avgThicknessRatio: areaSum > 0 ? tcSum / areaSum : 0.11,
    cruiseCl,
    cruiseMach,
    techClass,
  });
}
