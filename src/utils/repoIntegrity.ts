/**
 * Checks whether the parsed .vsp3 geometry component names match the active
 * solver CSV component table (catches CAD-to-artifact drift immediately).
 */

import type { ModelVariantData } from '../types/aero';
import type { ParsedVsp3Model } from '../types/vsp3';

export interface IntegrityCheckResult {
  inSync: boolean;
  missingInSolver: string[];
  missingInModel: string[];
  summary: string;
}

export function checkModelSolverSync(
  model: ParsedVsp3Model,
  variant: ModelVariantData
): IntegrityCheckResult {
  const modelNames = new Set(model.geoms.map((g) => g.name));
  const solverNames = new Set(variant.comp_geom.components.map((c) => c.name));

  const missingInSolver = Array.from(modelNames).filter((n) => !solverNames.has(n));
  const missingInModel = Array.from(solverNames).filter((n) => !modelNames.has(n));
  const inSync = missingInSolver.length === 0 && missingInModel.length === 0;

  return {
    inSync,
    missingInSolver,
    missingInModel,
    summary: inSync
      ? 'CAD & solver component names are in sync.'
      : `Drift detected: ${missingInSolver.length} missing in CSV, ${missingInModel.length} missing in .vsp3.`,
  };
}
