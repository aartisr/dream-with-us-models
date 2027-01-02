/**
 * Classical Prandtl Lifting-Line Theory (symmetric Fourier collocation) solver.
 * Computes spanwise lift loading, local Cl(y), induced downwash, Oswald span efficiency e,
 * and predicted stall-onset station directly from parsed OpenVSP WingSection geometry.
 */

import type { ParsedVsp3Model, VspGeomNode } from '../types/vsp3';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export interface SpanwiseStationResult {
  eta: number; // 2y / b in [0, 1]
  yM: number;
  chordM: number;
  clLocal: number;
  normalizedLoad: number; // c(y)*Cl(y) / (MAC * CL)
  ellipticRef: number; // ideal elliptic loading scaled to match integrated CL
  alphaIndDeg: number;
  cdiLocal: number;
}

export interface SpanwiseAnalysisResult {
  wingName: string;
  spanM: number;
  areaM2: number;
  aspectRatio: number;
  effectiveAR: number;
  hasWinglet: boolean;
  aoaDeg: number;
  mach: number;
  totalCL: number;
  totalCDi: number;
  oswaldE: number;
  stallOnsetEta: number;
  peakClLocal: number;
  stations: SpanwiseStationResult[];
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const mat = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(mat[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const v = Math.abs(mat[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = mat[col];
      mat[col] = mat[pivotRow];
      mat[pivotRow] = tmp;
    }

    const pivot = mat[col][col];
    for (let j = col; j <= n; j += 1) {
      mat[col][j] /= pivot;
    }

    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = mat[r][col];
      for (let j = col; j <= n; j += 1) {
        mat[r][j] -= factor * mat[col][j];
      }
    }
  }

  return mat.map((row) => row[n]);
}

function findPrimaryWing(model: ParsedVsp3Model): VspGeomNode | null {
  let best: VspGeomNode | null = null;
  let bestScore = 0;
  for (const g of model.geoms) {
    if (g.typeName !== 'Wing' || g.role !== 'wing') continue;
    const secs = g.wingSections ?? [];
    const area = secs.reduce((s, sec) => s + 0.5 * (sec.rootChord + sec.tipChord) * sec.span, 0);
    if (area > bestScore) {
      bestScore = area;
      best = g;
    }
  }
  return best;
}

export function computeSpanwiseLiftDistribution(
  model: ParsedVsp3Model,
  aoaDeg: number,
  mach: number
): SpanwiseAnalysisResult | null {
  const wing = findPrimaryWing(model);
  if (!wing || !wing.wingSections || wing.wingSections.length === 0) return null;

  const secs = wing.wingSections;
  const mult = wing.symPlanarXZ ? 2 : 1;

  // Build cumulative spanwise lookup table for chord, twist, camber, sweep
  const knots: Array<{ y: number; chord: number; twistDeg: number; camber: number }> = [
    {
      y: 0,
      chord: secs[0].rootChord,
      twistDeg: 0,
      camber: wing.wingRootCurve?.camber ?? secs[0].curve.camber,
    },
  ];
  let cumY = 0;
  let halfArea = 0;
  let wingletHeight = 0;
  let sweepSum = 0;
  let macNum = 0;

  for (const sec of secs) {
    const isWinglet = Math.abs(sec.dihedralDeg) > 45;
    if (isWinglet) {
      wingletHeight += sec.span * Math.abs(Math.sin(sec.dihedralDeg * DEG2RAD));
    }
    const dy = sec.projectedSpan > 0 ? sec.projectedSpan : sec.span * Math.max(0.05, Math.cos(sec.dihedralDeg * DEG2RAD));
    const sPanel = 0.5 * (sec.rootChord + sec.tipChord) * sec.span;
    const lambda = sec.tipChord / Math.max(0.01, sec.rootChord);
    const macPanel = (2 / 3) * sec.rootChord * ((1 + lambda + lambda * lambda) / (1 + lambda));
    halfArea += sPanel;
    sweepSum += sec.sweepDeg * sPanel;
    macNum += macPanel * sPanel;

    if (!isWinglet) {
      cumY += dy;
      knots.push({
        y: cumY,
        chord: sec.tipChord,
        twistDeg: sec.twistDeg,
        camber: sec.curve.camber,
      });
    }
  }

  const halfSpan = Math.max(0.2, cumY);
  const totalSpan = halfSpan * mult;
  const totalArea = Math.max(0.1, halfArea * mult);
  const mac = halfArea > 0 ? macNum / halfArea : secs[0].rootChord;
  const avgSweepRad = (halfArea > 0 ? sweepSum / halfArea : 0) * DEG2RAD;
  const ar = (totalSpan * totalSpan) / totalArea;
  const hasWinglet = wingletHeight > 0.1;
  // Whitcomb/Raymer heuristic winglet effective AR bonus
  const effectiveAR = hasWinglet ? ar * (1 + 1.9 * (wingletHeight / totalSpan)) : ar;

  const interp = (yAbs: number) => {
    const yClamped = Math.max(0, Math.min(halfSpan, yAbs));
    for (let i = 0; i < knots.length - 1; i += 1) {
      const a = knots[i];
      const b = knots[i + 1];
      if (yClamped <= b.y || i === knots.length - 2) {
        const t = b.y > a.y ? (yClamped - a.y) / (b.y - a.y) : 0;
        return {
          chord: a.chord + (b.chord - a.chord) * t,
          twistDeg: a.twistDeg + (b.twistDeg - a.twistDeg) * t,
          camber: a.camber + (b.camber - a.camber) * t,
        };
      }
    }
    const last = knots[knots.length - 1];
    return { chord: last.chord, twistDeg: last.twistDeg, camber: last.camber };
  };

  // Compressibility & sweep corrected 2D section lift slope
  const mSafe = Math.min(0.86, Math.max(0.0, mach));
  const beta = Math.sqrt(Math.max(0.2, 1 - mSafe * mSafe));
  const a0 = (2 * Math.PI * 0.95 * Math.max(0.45, Math.cos(avgSweepRad))) / beta;

  // M = 18 odd harmonic Fourier collocation stations along semi-span (0 < theta <= pi/2)
  const M = 18;
  const thetas: number[] = [];
  const ys: number[] = [];
  const chords: number[] = [];
  const mus: number[] = [];
  const rhs: number[] = [];

  for (let m = 1; m <= M; m += 1) {
    const theta = (m * Math.PI) / (2 * M);
    const y = halfSpan * Math.cos(theta);
    const local = interp(y);
    const alpha0Deg = -(local.camber * 100) * 0.95;
    const alphaAbsRad = (aoaDeg + local.twistDeg - alpha0Deg) * DEG2RAD;
    const mu = (local.chord * a0) / (4 * totalSpan);

    thetas.push(theta);
    ys.push(y);
    chords.push(local.chord);
    mus.push(mu);
    rhs.push(mu * Math.sin(theta) * alphaAbsRad);
  }

  const mat: number[][] = Array.from({ length: M }, () => new Array(M).fill(0));
  for (let i = 0; i < M; i += 1) {
    const th = thetas[i];
    const sinTh = Math.sin(th);
    const mu = mus[i];
    for (let j = 0; j < M; j += 1) {
      const n = 2 * j + 1; // odd harmonics: 1, 3, 5, ...
      mat[i][j] = Math.sin(n * th) * (mu * n + sinTh);
    }
  }

  const coeffs = solveLinearSystem(mat, rhs);
  const A1 = coeffs[0] || 0;
  let delta = 0;
  for (let j = 1; j < M; j += 1) {
    const n = 2 * j + 1;
    if (Math.abs(A1) > 1e-10) {
      delta += n * Math.pow(coeffs[j] / A1, 2);
    }
  }

  const rawE = 1 / (1 + Math.max(0, delta));
  const oswaldE = Math.min(0.999, Math.max(0.55, hasWinglet ? Math.min(0.96, rawE * (effectiveAR / ar)) : rawE));
  const totalCL = Math.PI * ar * A1;
  const totalCDi = (totalCL * totalCL) / (Math.PI * effectiveAR * Math.min(0.999, rawE));

  const stations: SpanwiseStationResult[] = [];
  let stallOnsetEta = 0;
  let peakClLocal = -Infinity;

  for (let i = M - 1; i >= 0; i -= 1) {
    const th = thetas[i];
    const sinTh = Math.sin(th);
    const y = ys[i];
    const eta = y / halfSpan;
    const chord = Math.max(0.05, chords[i]);

    let gammaNorm = 0;
    let downwash = 0;
    for (let j = 0; j < M; j += 1) {
      const n = 2 * j + 1;
      const sinNt = Math.sin(n * th);
      gammaNorm += coeffs[j] * sinNt;
      if (sinTh > 1e-5) {
        downwash += n * coeffs[j] * (sinNt / sinTh);
      }
    }

    const clLocal = ((2 * totalSpan) / chord) * gammaNorm;
    const normalizedLoad = Math.abs(totalCL) > 1e-4 ? (chord * clLocal) / (mac * totalCL) : 0;
    const ellipticRef = (4 / Math.PI) * sinTh * (totalArea / (totalSpan * mac));
    const cdiLocal = clLocal * downwash;

    if (clLocal > peakClLocal) {
      peakClLocal = clLocal;
      stallOnsetEta = eta;
    }

    stations.push({
      eta,
      yM: y,
      chordM: chord,
      clLocal,
      normalizedLoad,
      ellipticRef,
      alphaIndDeg: downwash * RAD2DEG,
      cdiLocal,
    });
  }

  return {
    wingName: wing.name,
    spanM: totalSpan,
    areaM2: totalArea,
    aspectRatio: ar,
    effectiveAR,
    hasWinglet,
    aoaDeg,
    mach,
    totalCL,
    totalCDi,
    oswaldE,
    stallOnsetEta,
    peakClLocal,
    stations,
  };
}
