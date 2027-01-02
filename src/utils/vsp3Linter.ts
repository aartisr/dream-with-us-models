/**
 * Client-side OpenVSP (.vsp3) geometry & topology health linter.
 * Flags common modeling errors before running expensive VSPAERO or CFD sweeps.
 */

import type { ParsedVsp3Model } from '../types/vsp3';

export type LintSeverity = 'error' | 'warning' | 'info';

export interface Vsp3LintIssue {
  id: string;
  severity: LintSeverity;
  geomName: string;
  rule: string;
  message: string;
}

export interface Vsp3LintReport {
  issues: Vsp3LintIssue[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
  status: 'clean' | 'warnings' | 'errors';
}

export function lintVsp3Model(model: ParsedVsp3Model): Vsp3LintReport {
  const issues: Vsp3LintIssue[] = [];
  const idSet = new Set(model.geoms.map((g) => g.id));
  const nameCounts = new Map<string, number>();

  for (const g of model.geoms) {
    nameCounts.set(g.name, (nameCounts.get(g.name) ?? 0) + 1);
  }

  // 1. Duplicate names
  for (const [name, count] of nameCounts.entries()) {
    if (count > 1) {
      issues.push({
        id: `dup-${name}`,
        severity: 'warning',
        geomName: name,
        rule: 'Duplicate Geom Name',
        message: `${count} components share the name "${name}". Rename for unambiguous CSV/residual tracking.`,
      });
    }
  }

  // 2. Per-geom checks
  let hasWing = false;
  let hasFuselage = false;

  for (const g of model.geoms) {
    if (g.role === 'wing') hasWing = true;
    if (g.role === 'fuselage') hasFuselage = true;

    // Disconnected parent link
    if (g.parentId && g.parentId !== 'NONE' && !idSet.has(g.parentId)) {
      issues.push({
        id: `parent-${g.id}`,
        severity: 'warning',
        geomName: g.name,
        rule: 'Orphaned Parent Link',
        message: `References missing parent ID "${g.parentId}". Verify hierarchy in OpenVSP.`,
      });
    }

    // Inverted / negative or non-positive bounding box
    if (g.bbox.xLen <= 0 || g.bbox.yLen <= 0 || g.bbox.zLen <= 0) {
      issues.push({
        id: `bbox-${g.id}`,
        severity: 'info',
        geomName: g.name,
        rule: 'Degenerate Bounding Box',
        message: `One or more bounding dimensions are ≤ 0 m (${g.bbox.xLen.toFixed(2)} × ${g.bbox.yLen.toFixed(2)} × ${g.bbox.zLen.toFixed(2)} m).`,
      });
    }

    // Fuselage / body station checks
    if (g.fuselageStations && g.fuselageStations.length >= 2) {
      let prevX = -Infinity;
      let nonMono = false;
      for (const st of g.fuselageStations) {
        const x = st.xLocPct * st.refLength;
        if (x + 1e-4 < prevX) {
          nonMono = true;
          break;
        }
        prevX = x;
      }
      if (nonMono) {
        issues.push({
          id: `mono-${g.id}`,
          severity: 'error',
          geomName: g.name,
          rule: 'Non-Monotonic Stations',
          message: 'Fuselage cross-sections decrease in X station order, which can invert surface normals.',
        });
      }

      const maxD = Math.max(
        0.01,
        ...g.fuselageStations.map((s) => 0.5 * (s.width + s.height))
      );
      const len = Math.max(0.01, g.fuselageStations[0].refLength);
      const fr = len / maxD;
      if (fr < 1.2 || fr > 28) {
        issues.push({
          id: `fr-${g.id}`,
          severity: 'warning',
          geomName: g.name,
          rule: 'Extreme Fineness Ratio',
          message: `Body fineness ratio L/D ≈ ${fr.toFixed(2)} is outside typical streamlined bounds (1.2–28).`,
        });
      }
    }

    // Pod fineness check
    if (g.pod) {
      if (g.pod.length <= 0 || g.pod.fineRatio < 1.2 || g.pod.fineRatio > 30) {
        issues.push({
          id: `pod-${g.id}`,
          severity: 'warning',
          geomName: g.name,
          rule: 'Unusual Pod Fineness',
          message: `Pod length ${g.pod.length.toFixed(2)} m with L/D = ${g.pod.fineRatio.toFixed(2)} may distort Hoerner form factor.`,
        });
      }
    }

    // Wing section checks
    if (g.wingSections && g.wingSections.length > 0) {
      let badAirfoil = false;
      let badSpan = false;
      let badChord = false;
      let stepCount = 0;

      for (let i = 0; i < g.wingSections.length; i += 1) {
        const s = g.wingSections[i];
        if (s.span <= 0.001) badSpan = true;
        if (s.rootChord <= 0.001 || s.tipChord <= 0.001) badChord = true;
        if (s.curve.thickChord <= 0.005 || s.curve.thickChord > 0.45) badAirfoil = true;
        if (i > 0) {
          const prevTip = g.wingSections[i - 1].tipChord;
          if (Math.abs(s.rootChord - prevTip) / Math.max(0.01, prevTip) > 0.08) {
            stepCount += 1;
          }
        }
      }

      if (badSpan) {
        issues.push({
          id: `span-${g.id}`,
          severity: 'error',
          geomName: g.name,
          rule: 'Zero/Negative Wing Span',
          message: 'Contains a wing section with span ≤ 0 m.',
        });
      }
      if (badChord) {
        issues.push({
          id: `chord-${g.id}`,
          severity: 'error',
          geomName: g.name,
          rule: 'Zero/Negative Chord',
          message: 'Contains a wing section with root or tip chord ≤ 0 m.',
        });
      }
      if (badAirfoil) {
        issues.push({
          id: `tc-${g.id}`,
          severity: 'warning',
          geomName: g.name,
          rule: 'Airfoil t/c Out of Bounds',
          message: 'Airfoil thickness-to-chord ratio is ≤ 0.5% or > 45%; check for inverted or degenerate airfoil.',
        });
      }
      if (stepCount > 0) {
        issues.push({
          id: `step-${g.id}`,
          severity: 'info',
          geomName: g.name,
          rule: 'Chord Continuity Step',
          message: `${stepCount} section boundary(s) show >8% chord jump between tip and next root.`,
        });
      }
    }
  }

  if (!hasWing) {
    issues.push({
      id: 'missing-wing',
      severity: 'info',
      geomName: model.vehicleName,
      rule: 'No Main Wing Role',
      message: 'No component classified as main wing; lifting-line and M_dd checks will be unavailable.',
    });
  }
  if (!hasFuselage) {
    issues.push({
      id: 'missing-fuse',
      severity: 'info',
      geomName: model.vehicleName,
      rule: 'No Fuselage Role',
      message: 'No component classified as fuselage; flying-wing or component-only model detected.',
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    issues,
    errorCount,
    warningCount,
    infoCount,
    status: errorCount > 0 ? 'errors' : warningCount > 0 ? 'warnings' : 'clean',
  };
}
