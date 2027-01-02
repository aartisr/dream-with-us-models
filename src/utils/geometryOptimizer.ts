/**
 * Geometry fineness & aerodynamic sweet-spot diagnostic engine.
 * Evaluates deterministic subsonic transport benchmarks (Raymer / Roskam / Hoerner)
 * and surfaces up to 5 ranked, actionable engineering observations.
 */

import type { ParsedVsp3Model } from '../types/vsp3';
import type { StabilityResult } from './stabilityAnalyzer';

export interface BenchmarkTrack {
  id: string;
  label: string;
  value: number;
  unit: string;
  minTrack: number;
  maxTrack: number;
  sweetMin: number;
  sweetMax: number;
  status: 'optimal' | 'caution' | 'alert';
  note: string;
}

export interface OptimizerRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'info';
  title: string;
  detail: string;
}

export interface SweetSpotReport {
  tracks: BenchmarkTrack[];
  recommendations: OptimizerRecommendation[];
  optimalCount: number;
  totalCount: number;
}

export interface SweetSpotInput {
  model: ParsedVsp3Model;
  mach: number;
  totalSwetM2: number;
  sRefM2: number;
  stability?: StabilityResult | null;
}

export function evaluateSweetSpots({
  model,
  mach,
  totalSwetM2,
  sRefM2,
  stability,
}: SweetSpotInput): SweetSpotReport {
  const tracks: BenchmarkTrack[] = [];
  const recs: OptimizerRecommendation[] = [];

  // 1. Fuselage fineness ratio (L / D_eq)
  const fuse = model.geoms.find((g) => g.role === 'fuselage');
  if (fuse && fuse.bbox.xLen > 0.2) {
    const dEq = Math.max(0.1, 0.5 * (fuse.bbox.yLen + fuse.bbox.zLen));
    const fr = fuse.bbox.xLen / dEq;
    const sweetMin = 7.5;
    const sweetMax = 12.0;
    const status = fr >= sweetMin && fr <= sweetMax ? 'optimal' : fr >= 6 && fr <= 14 ? 'caution' : 'alert';
    tracks.push({
      id: 'fineness',
      label: 'Fuselage Fineness (L / D)',
      value: fr,
      unit: '',
      minTrack: 3,
      maxTrack: 18,
      sweetMin,
      sweetMax,
      status,
      note:
        fr < sweetMin
          ? 'Relatively blunt body — elevated pressure drag'
          : fr > sweetMax
            ? 'Slender body — excess wetted skin friction area'
            : 'Inside low-drag subsonic transport band',
    });
    if (fr < 6.5) {
      recs.push({
        id: 'rec-fr-low',
        priority: 'high',
        title: `Fuselage fineness ratio is low (${fr.toFixed(1)})`,
        detail: 'Lengthening the fuselage or smoothing aft closure tapers toward 7.5–10 reduces separation and form drag.',
      });
    } else if (fr > 13.5) {
      recs.push({
        id: 'rec-fr-high',
        priority: 'medium',
        title: `Fuselage is slender (${fr.toFixed(1)} L/D)`,
        detail: 'Fineness above 12 adds structural bending weight and extra skin-friction wetted area per unit cabin volume.',
      });
    }
  }

  // 2. Main wing parameters (AR, taper, avg t/c)
  const wing = model.geoms.find((g) => g.role === 'wing');
  if (wing && wing.wingSections && wing.wingSections.length > 0) {
    const mult = wing.symPlanarXZ ? 2 : 1;
    let halfSpan = 0;
    let halfArea = 0;
    let tcSum = 0;
    let rootChord = wing.wingSections[0].rootChord;
    const tipChord = wing.wingSections[wing.wingSections.length - 1].tipChord;

    for (const s of wing.wingSections) {
      const b = Math.max(0.01, s.projectedSpan > 0 ? s.projectedSpan : s.span);
      const area = 0.5 * (s.rootChord + s.tipChord) * b;
      halfSpan += b;
      halfArea += area;
      tcSum += s.curve.thickChord * area;
    }

    const span = halfSpan * mult;
    const area = Math.max(0.1, halfArea * mult);
    const ar = (span * span) / area;
    const taper = rootChord > 0.01 ? tipChord / rootChord : 0.35;
    const avgTc = halfArea > 0 ? tcSum / halfArea : 0.11;

    const arSweetMin = mach >= 0.7 ? 7.5 : 8.5;
    const arSweetMax = mach >= 0.7 ? 11.5 : 16.0;
    const arStatus = ar >= arSweetMin && ar <= arSweetMax ? 'optimal' : ar >= 6 && ar <= 18 ? 'caution' : 'alert';
    tracks.push({
      id: 'ar',
      label: 'Main Wing Aspect Ratio (AR)',
      value: ar,
      unit: '',
      minTrack: 4,
      maxTrack: 20,
      sweetMin: arSweetMin,
      sweetMax: arSweetMax,
      status: arStatus,
      note:
        ar < arSweetMin
          ? 'Lower AR increases cruise lift-induced drag'
          : ar > arSweetMax
            ? 'Very high AR raises wing-root bending mass'
            : `Well balanced for Mach ${mach.toFixed(2)}`,
    });
    if (ar < 7.0) {
      recs.push({
        id: 'rec-ar-low',
        priority: 'high',
        title: `Main wing AR (${ar.toFixed(1)}) limits cruise L/D`,
        detail: 'Increasing wingspan or adding canted winglets within gate limits lowers induced drag (CDi ∝ 1/AR).',
      });
    }

    const taperStatus = taper >= 0.25 && taper <= 0.45 ? 'optimal' : taper >= 0.18 && taper <= 0.6 ? 'caution' : 'alert';
    tracks.push({
      id: 'taper',
      label: 'Wing Taper Ratio (λ)',
      value: taper,
      unit: '',
      minTrack: 0.1,
      maxTrack: 1.0,
      sweetMin: 0.25,
      sweetMax: 0.45,
      status: taperStatus,
      note:
        taper < 0.25
          ? 'Aggressive taper — check tip-stall margin'
          : taper > 0.45
            ? 'Higher taper increases tip vortex loading'
            : 'Near-elliptic span loading efficiency',
    });
    if (taper < 0.22) {
      recs.push({
        id: 'rec-taper-low',
        priority: 'medium',
        title: `Low taper ratio (λ = ${taper.toFixed(2)}) risks tip stall`,
        detail: 'Adding moderate geometric washout (-2° to -3° at tip) or widening tip chord protects outboard stall margin.',
      });
    } else if (taper > 0.55) {
      recs.push({
        id: 'rec-taper-high',
        priority: 'medium',
        title: `High taper ratio (λ = ${taper.toFixed(2)}) raises root bending`,
        detail: 'Tapering outer panels toward 0.30–0.40 improves Oswald efficiency and reduces wing structural mass.',
      });
    }

    const tcSweetMin = mach >= 0.72 ? 0.085 : 0.1;
    const tcSweetMax = mach >= 0.72 ? 0.135 : 0.16;
    const tcStatus = avgTc >= tcSweetMin && avgTc <= tcSweetMax ? 'optimal' : 'caution';
    tracks.push({
      id: 'tc',
      label: 'Avg Wing Thickness (t/c)',
      value: avgTc * 100,
      unit: '%',
      minTrack: 5,
      maxTrack: 20,
      sweetMin: tcSweetMin * 100,
      sweetMax: tcSweetMax * 100,
      status: tcStatus,
      note:
        avgTc > tcSweetMax
          ? `Thick for Mach ${mach.toFixed(2)} — transonic wave-drag risk`
          : avgTc < tcSweetMin
            ? 'Thin section — higher structural wing-box mass'
            : `Compatible with Mach ${mach.toFixed(2)} cruise`,
    });
    if (avgTc > 0.14 && mach >= 0.72) {
      recs.push({
        id: 'rec-tc-high',
        priority: 'high',
        title: `Wing t/c (${(avgTc * 100).toFixed(1)}%) is thick for Mach ${mach.toFixed(2)}`,
        detail: 'Reducing outer-panel thickness toward 10–12% significantly delays critical Mach wave drag rise.',
      });
    }
  }

  // 3. Wetted area ratio (Swet / Sref)
  if (totalSwetM2 > 1 && sRefM2 > 0.5) {
    const ratio = totalSwetM2 / sRefM2;
    const status = ratio >= 4.5 && ratio <= 6.8 ? 'optimal' : ratio <= 8.0 ? 'caution' : 'alert';
    tracks.push({
      id: 'swet-sref',
      label: 'Wetted Area Ratio (Swet / Sref)',
      value: ratio,
      unit: '',
      minTrack: 2,
      maxTrack: 12,
      sweetMin: 4.5,
      sweetMax: 6.8,
      status,
      note:
        ratio > 6.8
          ? 'High wetted area per wing area — parasite drag penalty'
          : ratio < 4.5
            ? 'Compact clean aerodynamic layout'
            : 'Typical widebody transport range',
    });
    if (ratio > 7.2) {
      recs.push({
        id: 'rec-swet-high',
        priority: 'medium',
        title: `Elevated wetted-area ratio (${ratio.toFixed(2)})`,
        detail: 'Dorsal fairings, external pods, or oversized fuselage area push skin-friction drag up relative to wing reference area.',
      });
    }
  }

  // 4. Tail volumes from stability analyzer
  if (stability?.tails.hasHstab) {
    const vh = stability.tails.vh;
    const status = vh >= 0.5 && vh <= 1.0 ? 'optimal' : vh >= 0.35 && vh <= 1.25 ? 'caution' : 'alert';
    tracks.push({
      id: 'vh',
      label: 'Horizontal Tail Volume (Vh)',
      value: vh,
      unit: '',
      minTrack: 0.2,
      maxTrack: 1.5,
      sweetMin: 0.5,
      sweetMax: 1.0,
      status,
      note:
        vh < 0.5
          ? 'Small pitch authority — check aft-CG trim margin'
          : vh > 1.0
            ? 'Oversized tail — trim drag & weight penalty'
            : 'Standard Raymer transport sizing',
    });
    if (vh < 0.45) {
      recs.push({
        id: 'rec-vh-low',
        priority: 'high',
        title: `Horizontal tail volume is low (Vh = ${vh.toFixed(2)})`,
        detail: 'Increase horizontal stabilizer area by ~15–20% or shift aft to maintain adequate pitch control authority.',
      });
    }
  }

  if (stability?.tails.hasVstab) {
    const vv = stability.tails.vv;
    const status = vv >= 0.04 && vv <= 0.09 ? 'optimal' : vv >= 0.03 && vv <= 0.12 ? 'caution' : 'alert';
    tracks.push({
      id: 'vv',
      label: 'Vertical Tail Volume (Vv)',
      value: vv,
      unit: '',
      minTrack: 0.01,
      maxTrack: 0.15,
      sweetMin: 0.04,
      sweetMax: 0.09,
      status,
      note:
        vv < 0.04
          ? 'Check engine-out directional stability margin'
          : vv > 0.09
            ? 'Generous fin sizing — extra wetted drag'
            : 'Balanced directional stability sizing',
    });
  }

  // Fallback positive note when everything is tuned well
  if (recs.length === 0 && tracks.length > 0) {
    recs.push({
      id: 'rec-balanced',
      priority: 'info',
      title: 'Geometry aligns well with subsonic transport benchmarks',
      detail: 'All evaluated fineness, aspect-ratio, and tail-volume ratios sit inside recommended conceptual envelopes.',
    });
  }

  const orderWeight = { high: 0, medium: 1, info: 2 };
  recs.sort((a, b) => orderWeight[a.priority] - orderWeight[b.priority]);

  return {
    tracks,
    recommendations: recs.slice(0, 5),
    optimalCount: tracks.filter((t) => t.status === 'optimal').length,
    totalCount: tracks.length,
  };
}
