/**
 * Residual verification audit comparing client-side geometry estimates directly against
 * authoritative OpenVSP 3.57.1 CompGeom / ParasiteBuildUp / Polar solver datasets.
 * Aggregates duplicate symmetric names (e.g., Nacelles_CF6_80C2_Twin) cleanly before diffing.
 */

import type { ModelVariantData } from '../types/aero';

export interface ResidualRow {
  name: string;
  solverSwet: number;
  estSwet: number;
  swetDeltaPct: number;
  solverF: number;
  estF: number;
  fDeltaPct: number;
  solverCd0Counts: number;
  estCd0Counts: number;
  cd0DeltaCounts: number;
  flagged: boolean;
}

export interface ResidualSummary {
  rows: ResidualRow[];
  totalSwetDeltaPct: number;
  totalFDeltaPct: number;
  totalCd0DeltaCounts: number;
  solverTotalSwet: number;
  estTotalSwet: number;
  solverTotalF: number;
  estTotalF: number;
  solverTotalCd0Counts: number;
  estTotalCd0Counts: number;
  flaggedCount: number;
}

function pctDiff(ref: number, est: number): number {
  if (Math.abs(ref) < 1e-6) return Math.abs(est) < 1e-6 ? 0 : 100;
  return ((est - ref) / ref) * 100;
}

export function computeSolverResiduals(
  solverVariant: ModelVariantData,
  estimatedVariant: ModelVariantData,
  thresholdPct = 15
): ResidualSummary {
  const swetSolver = new Map<string, number>();
  for (const c of solverVariant.comp_geom.components) {
    swetSolver.set(c.name, (swetSolver.get(c.name) ?? 0) + c.wet_area_m2);
  }
  const swetEst = new Map<string, number>();
  for (const c of estimatedVariant.comp_geom.components) {
    swetEst.set(c.name, (swetEst.get(c.name) ?? 0) + c.wet_area_m2);
  }

  const fSolver = new Map<string, { f: number; cd0: number }>();
  for (const p of solverVariant.parasite_drag.components) {
    const prev = fSolver.get(p.name) ?? { f: 0, cd0: 0 };
    fSolver.set(p.name, { f: prev.f + p.f_m2, cd0: prev.cd0 + p.cd0 });
  }
  const fEst = new Map<string, { f: number; cd0: number }>();
  for (const p of estimatedVariant.parasite_drag.components) {
    const prev = fEst.get(p.name) ?? { f: 0, cd0: 0 };
    fEst.set(p.name, { f: prev.f + p.f_m2, cd0: prev.cd0 + p.cd0 });
  }

  const names = Array.from(new Set([...swetSolver.keys(), ...fSolver.keys(), ...swetEst.keys()]));
  const rows: ResidualRow[] = names.map((name) => {
    const sSwet = swetSolver.get(name) ?? 0;
    const eSwet = swetEst.get(name) ?? 0;
    const sPd = fSolver.get(name) ?? { f: 0, cd0: 0 };
    const ePd = fEst.get(name) ?? { f: 0, cd0: 0 };
    const swetDeltaPct = pctDiff(sSwet, eSwet);
    const fDeltaPct = pctDiff(sPd.f, ePd.f);
    const sCounts = sPd.cd0 * 10000;
    const eCounts = ePd.cd0 * 10000;
    const flagged = sSwet > 1 && (Math.abs(swetDeltaPct) > thresholdPct || Math.abs(fDeltaPct) > thresholdPct);

    return {
      name,
      solverSwet: sSwet,
      estSwet: eSwet,
      swetDeltaPct,
      solverF: sPd.f,
      estF: ePd.f,
      fDeltaPct,
      solverCd0Counts: sCounts,
      estCd0Counts: eCounts,
      cd0DeltaCounts: eCounts - sCounts,
      flagged,
    };
  });

  const solverTotalSwet = solverVariant.comp_geom.totals.wet_area_m2;
  const estTotalSwet = estimatedVariant.comp_geom.totals.wet_area_m2;
  const solverTotalF = solverVariant.parasite_drag.totals.f_m2;
  const estTotalF = estimatedVariant.parasite_drag.totals.f_m2;
  const solverTotalCd0Counts = solverVariant.parasite_drag.totals.cd0_form * 10000;
  const estTotalCd0Counts = estimatedVariant.parasite_drag.totals.cd0_form * 10000;

  return {
    rows,
    totalSwetDeltaPct: pctDiff(solverTotalSwet, estTotalSwet),
    totalFDeltaPct: pctDiff(solverTotalF, estTotalF),
    totalCd0DeltaCounts: estTotalCd0Counts - solverTotalCd0Counts,
    solverTotalSwet,
    estTotalSwet,
    solverTotalF,
    estTotalF,
    solverTotalCd0Counts,
    estTotalCd0Counts,
    flaggedCount: rows.filter((r) => r.flagged).length,
  };
}
