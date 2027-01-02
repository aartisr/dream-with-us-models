/**
 * Conceptual horizontal-tail trim lift & trim induced drag estimator.
 * Computes how CG offset and zero-lift pitching moment (Cm0) trade into cruise drag counts.
 */

export interface TrimDragResult {
  hasTail: boolean;
  clTail: number;
  cdiTrim: number;
  cdiTrimCounts: number;
  trimForceRatioPct: number;
  direction: 'downforce' | 'upforce' | 'neutral';
  summary: string;
}

export function estimateTrimDrag(params: {
  hasHstab: boolean;
  sHM2: number;
  lHM: number;
  vh: number;
  sWM2: number;
  macM: number;
  xAcM: number;
  xCgM: number;
  cruiseCl: number;
  cm0?: number;
  tailAspectRatio?: number;
  tailEfficiency?: number;
}): TrimDragResult {
  if (!params.hasHstab || params.sHM2 <= 0.1 || params.lHM <= 0.1 || params.sWM2 <= 0.1) {
    return {
      hasTail: false,
      clTail: 0,
      cdiTrim: 0,
      cdiTrimCounts: 0,
      trimForceRatioPct: 0,
      direction: 'neutral',
      summary: 'No horizontal stabilizer detected for trim-drag screening.',
    };
  }

  const cm0 = params.cm0 ?? -0.08; // typical cambered subsonic wing
  const cgOffsetMac = (params.xCgM - params.xAcM) / Math.max(0.1, params.macM); // negative = CG fwd of AC
  const etaH = 0.9;
  const arH = params.tailAspectRatio ?? 4.8;
  const eH = params.tailEfficiency ?? 0.82;

  // Pitch moment equilibrium: Cm0 + CL*(xCg - xAc)/MAC - ηh * Vh * CL_h = 0
  const clTail = (cm0 + params.cruiseCl * cgOffsetMac) / Math.max(0.05, etaH * params.vh);
  const cdiTailLocal = (clTail * clTail) / (Math.PI * arH * eH);
  // Refer tail induced drag back to main wing area Sref
  const cdiTrim = etaH * (params.sHM2 / params.sWM2) * cdiTailLocal;
  const cdiTrimCounts = cdiTrim * 10000;
  const trimForceRatioPct =
    params.cruiseCl > 0.01 ? ((etaH * (params.sHM2 / params.sWM2) * clTail) / params.cruiseCl) * 100 : 0;

  const direction: TrimDragResult['direction'] =
    clTail < -0.01 ? 'downforce' : clTail > 0.01 ? 'upforce' : 'neutral';

  const summary =
    direction === 'downforce'
      ? `Tail carries negative lift (CL_h = ${clTail.toFixed(2)}), costing ~${cdiTrimCounts.toFixed(1)} drag counts.`
      : direction === 'upforce'
        ? `Tail carries slight positive lift (CL_h = +${clTail.toFixed(2)}), costing ~${cdiTrimCounts.toFixed(1)} drag counts.`
        : 'Near-zero trim load in cruise.';

  return {
    hasTail: true,
    clTail,
    cdiTrim,
    cdiTrimCounts,
    trimForceRatioPct,
    direction,
    summary,
  };
}
