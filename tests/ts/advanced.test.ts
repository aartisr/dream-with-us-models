import test from 'node:test';
import assert from 'node:assert/strict';
import { convArea, convLength, convMassTonnes, fmtTempC } from '../../src/utils/units';
import { lintVsp3Model } from '../../src/utils/vsp3Linter';
import { buildDragWaterfall } from '../../src/utils/dragWaterfall';
import { estimateTrimDrag } from '../../src/utils/trimDrag';
import { buildCgEnvelope } from '../../src/utils/cgEnvelope';
import { buildVnEnvelope } from '../../src/utils/flightEnvelope';
import { computeCryoThermalBudget } from '../../src/utils/cryoThermal';
import { checkModelSolverSync } from '../../src/utils/repoIntegrity';
import { analyzeStability, MASS_PRESETS } from '../../src/utils/stabilityAnalyzer';
import type { ParsedVsp3Model } from '../../src/types/vsp3';
import type { ModelVariantData } from '../../src/types/aero';

function makeVariant(parts: Array<{ name: string; wet: number; f: number }>): ModelVariantData {
  const wetTot = parts.reduce((s, p) => s + p.wet, 0);
  const fTot = parts.reduce((s, p) => s + p.f, 0);
  return {
    prefix: 'test',
    comp_geom: {
      totals: { name: 'Totals', theo_area_m2: wetTot, wet_area_m2: wetTot, theo_vol_m3: 100, wet_vol_m3: 100 },
      components: parts.map((p) => ({
        name: p.name,
        theo_area_m2: p.wet,
        wet_area_m2: p.wet,
        theo_vol_m3: 10,
        wet_vol_m3: 10,
      })),
    },
    parasite_drag: {
      conditions: { mach: 0.8, altitude_m: 10668, vinf_m_s: 237, s_ref_m2: 260 },
      totals: { f_m2: fTot, cd0_form: fTot / 260 },
      components: parts.map((p) => ({
        name: p.name,
        s_wet_m2: p.wet,
        ff: 1.2,
        re: 1e7,
        cf: 0.0025,
        q: 1,
        f_m2: p.f,
        cd0: p.f / 260,
        pct_total: fTot > 0 ? (p.f / fTot) * 100 : 0,
      })),
    },
    polar_m080: [],
  };
}

function makeBadModel(): ParsedVsp3Model {
  return {
    fileName: 'bad.vsp3',
    vehicleName: 'BadModel',
    vspVersion: '3.57.1',
    bbox: { xMin: 0, xLen: 10, yMin: -5, yLen: 10, zMin: 0, zLen: 3 },
    geoms: [
      {
        id: 'f1',
        name: 'DupName',
        typeName: 'Fuselage',
        rawTypeName: 'Fuselage',
        role: 'fuselage',
        parentId: 'MISSING',
        xform: { x: 0, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: false,
        bbox: { xMin: 0, xLen: 10, yMin: -1, yLen: 2, zMin: -1, zLen: 2 },
        tessU: 10,
        tessW: 10,
        fuselageStations: [
          { xLocPct: 0.5, yLocPct: 0, zLocPct: 0, refLength: 10, curveType: 'Ellipse', width: 2, height: 2, superM: 2, superN: 2, superMBot: 2, superNBot: 2 },
          { xLocPct: 0.2, yLocPct: 0, zLocPct: 0, refLength: 10, curveType: 'Ellipse', width: 2, height: 2, superM: 2, superN: 2, superMBot: 2, superNBot: 2 },
        ],
      },
      {
        id: 'w1',
        name: 'DupName',
        typeName: 'Wing',
        rawTypeName: 'Wing',
        role: 'wing',
        parentId: 'f1',
        xform: { x: 4, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: true,
        bbox: { xMin: 4, xLen: 2, yMin: -5, yLen: 10, zMin: 0, zLen: 0.5 },
        tessU: 8,
        tessW: 8,
        wingSections: [
          {
            span: 0,
            projectedSpan: 0,
            rootChord: 2,
            tipChord: 1,
            sweepDeg: 10,
            sweepLocation: 0.25,
            dihedralDeg: 0,
            twistDeg: 0,
            twistLocation: 0,
            sectTessU: 8,
            curve: { typeName: 'FOUR_SERIES', chord: 1, camber: 0, camberLoc: 0.4, thickChord: 0.001, invert: false, sharpTE: true },
          },
        ],
      },
    ],
  };
}

test('units: SI <-> Imperial conversions match standard factors', () => {
  assert.ok(Math.abs(convLength(10, 'imperial') - 32.8084) < 0.01);
  assert.ok(Math.abs(convArea(100, 'imperial') - 1076.39) < 0.1);
  assert.ok(Math.abs(convMassTonnes(10, 'imperial') - 22.0462) < 0.01);
  assert.equal(fmtTempC(0, 'imperial'), '32 °F');
});

test('vsp3Linter: flags non-monotonic stations, zero span, duplicate names, orphan parent, and thin airfoil', () => {
  const report = lintVsp3Model(makeBadModel());
  assert.equal(report.status, 'errors');
  assert.ok(report.errorCount >= 2);
  assert.ok(report.warningCount >= 3);
  const rules = report.issues.map((i) => i.rule);
  assert.ok(rules.includes('Non-Monotonic Stations'));
  assert.ok(rules.includes('Zero/Negative Wing Span'));
  assert.ok(rules.includes('Duplicate Geom Name'));
  assert.ok(rules.includes('Orphaned Parent Link'));
  assert.ok(rules.includes('Airfoil t/c Out of Bounds'));
});

test('dragWaterfall: computes exact A-to-B component deltas and aggregates duplicates', () => {
  const base = makeVariant([
    { name: 'Fuselage', wet: 700, f: 1.4 },
    { name: 'Nacelle', wet: 40, f: 0.2 },
    { name: 'Nacelle', wet: 40, f: 0.2 },
  ]);
  const target = makeVariant([
    { name: 'Fuselage', wet: 650, f: 1.3 },
    { name: 'Nacelle', wet: 80, f: 0.4 },
    { name: 'Fairing', wet: 120, f: 0.35 },
  ]);
  const wf = buildDragWaterfall(base, target, 'f_m2');
  assert.ok(Math.abs(wf.netDelta - (2.05 - 1.8)) < 1e-6);
  const fairingStep = wf.steps.find((s) => s.name === 'Fairing')!;
  assert.ok(Math.abs(fairingStep.delta - 0.35) < 1e-6);
  const fusStep = wf.steps.find((s) => s.name === 'Fuselage')!;
  assert.ok(Math.abs(fusStep.delta + 0.1) < 1e-6);
  assert.equal(wf.steps.find((s) => s.name === 'Nacelle'), undefined);
});

test('trimDrag: forward CG increases tail downforce and positive induced trim drag', () => {
  const fwd = estimateTrimDrag({
    hasHstab: true,
    sHM2: 60,
    lHM: 22,
    vh: 0.85,
    sWM2: 260,
    macM: 6,
    xAcM: 22,
    xCgM: 20.5,
    cruiseCl: 0.5,
    cm0: -0.08,
  });
  const nearAc = estimateTrimDrag({
    hasHstab: true,
    sHM2: 60,
    lHM: 22,
    vh: 0.85,
    sWM2: 260,
    macM: 6,
    xAcM: 22,
    xCgM: 22.8,
    cruiseCl: 0.5,
    cm0: -0.08,
  });
  assert.ok(fwd.clTail < 0);
  assert.ok(fwd.cdiTrimCounts > nearAc.cdiTrimCounts);
});

test('cgEnvelope: generates valid 8-point loading loop across phases', () => {
  const model: ParsedVsp3Model = {
    fileName: 't.vsp3',
    vehicleName: 'T',
    vspVersion: '3.57.1',
    bbox: { xMin: 0, xLen: 50, yMin: -24, yLen: 48, zMin: -3, zLen: 15 },
    geoms: [
      { id: 'f', name: 'F', typeName: 'Fuselage', rawTypeName: 'Fuselage', role: 'fuselage', parentId: 'NONE', xform: { x: 0, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 }, symPlanarXZ: false, bbox: { xMin: 0, xLen: 50, yMin: -2.5, yLen: 5, zMin: -2.5, zLen: 5 }, tessU: 10, tessW: 10 },
      { id: 'w', name: 'W', typeName: 'Wing', rawTypeName: 'Wing', role: 'wing', parentId: 'f', xform: { x: 18, y: 0, z: -1, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 }, symPlanarXZ: true, bbox: { xMin: 18, xLen: 10, yMin: -24, yLen: 48, zMin: -1, zLen: 2 }, tessU: 10, tessW: 10 },
      { id: 'h', name: 'H', typeName: 'Wing', rawTypeName: 'Wing', role: 'hstab', parentId: 'f', xform: { x: 43, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 }, symPlanarXZ: true, bbox: { xMin: 43, xLen: 4, yMin: -8, yLen: 16, zMin: 0, zLen: 1 }, tessU: 8, tessW: 8 },
    ],
  };
  const stab = analyzeStability(model, MASS_PRESETS[0]);
  const env = buildCgEnvelope(stab);
  assert.ok(env !== null);
  assert.equal(env.points.length, 8);
  assert.ok(env.aftLimitPctMac > env.fwdLimitPctMac);
});

test('flightEnvelope: produces ordered speeds VS1 < VA and VC < VD', () => {
  const vn = buildVnEnvelope({
    massTonnes: 180,
    wingAreaM2: 280,
    cruiseMach: 0.8,
    cruiseAltitudeM: 10668,
    cruiseLod: 19,
  });
  assert.ok(vn.vStall1gMS < vn.vAMs);
  assert.ok(vn.vCMs < vn.vDMs);
  assert.ok(vn.estInitialClimbMS > 0);
  assert.ok(vn.estServiceCeilingM > 10668);
});

test('cryoThermal: thicker MLI reduces boil-off rate and increases insulation mass', () => {
  const thin = computeCryoThermalBudget({ fuelKind: 'lng', tankVolumeM3: 100, mliThicknessMm: 30, ambientTempC: 25 });
  const thick = computeCryoThermalBudget({ fuelKind: 'lng', tankVolumeM3: 100, mliThicknessMm: 100, ambientTempC: 25 });
  assert.ok(thick.borPctPerDay < thin.borPctPerDay);
  assert.ok(thick.holdTimeDaysToVent > thin.holdTimeDaysToVent);
  assert.ok(thick.insulationMassKg > thin.insulationMassKg);
});

test('repoIntegrity: flags mismatched component names between .vsp3 and solver CSV', () => {
  const model = makeBadModel();
  const variant = makeVariant([{ name: 'OtherName', wet: 100, f: 1 }]);
  const chk = checkModelSolverSync(model, variant);
  assert.equal(chk.inSync, false);
  assert.ok(chk.missingInSolver.includes('DupName'));
  assert.ok(chk.missingInModel.includes('OtherName'));
});
