import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSpanwiseLiftDistribution } from '../../src/utils/spanwiseAero';
import {
  buildPayloadRangeEnvelope,
  computeBreguetMission,
  FUEL_PRESETS,
} from '../../src/utils/missionPerf';
import { estimateTransonicMdd } from '../../src/utils/transonicAero';
import { computeSolverResiduals } from '../../src/utils/solverResiduals';
import {
  evaluateRulePack,
  getRulePackById,
} from '../../src/utils/certificationRules';
import {
  analyzeStability,
  MASS_PRESETS,
} from '../../src/utils/stabilityAnalyzer';
import {
  computeParetoFrontier,
  type TradeStudyModelRow,
} from '../../src/utils/paretoAnalyzer';
import { generateOpenVspRunScript } from '../../src/utils/vspscriptGenerator';
import type { ParsedVsp3Model, AirfoilCurve, WingSectionSpec } from '../../src/types/vsp3';
import type { ModelVariantData } from '../../src/types/aero';

function makeAirfoil(camber = 0.02, thickChord = 0.12): AirfoilCurve {
  return {
    typeName: 'FOUR_SERIES',
    chord: 1,
    camber,
    camberLoc: 0.4,
    thickChord,
    invert: false,
    sharpTE: true,
  };
}

function makeWingSection(
  span: number,
  rootChord: number,
  tipChord: number,
  sweepDeg = 25,
  twistDeg = -1.5,
  dihedralDeg = 4,
  camber = 0.02,
  thickChord = 0.12
): WingSectionSpec {
  return {
    span,
    projectedSpan: span * Math.cos((dihedralDeg * Math.PI) / 180),
    rootChord,
    tipChord,
    sweepDeg,
    sweepLocation: 0.25,
    dihedralDeg,
    twistDeg,
    twistLocation: 0,
    sectTessU: 10,
    curve: makeAirfoil(camber, thickChord),
  };
}

function makeEllipticWingModel(halfSpan = 20, rootChord = 4.0, sections = 16): ParsedVsp3Model {
  const wingSections: WingSectionSpec[] = [];
  for (let i = 0; i < sections; i += 1) {
    const y0 = (i / sections) * halfSpan;
    const y1 = ((i + 1) / sections) * halfSpan;
    const c0 = rootChord * Math.sqrt(Math.max(0.01, 1 - (y0 / halfSpan) ** 2));
    const c1 = Math.max(0.15, rootChord * Math.sqrt(Math.max(0.002, 1 - (y1 / halfSpan) ** 2)));
    wingSections.push(makeWingSection(y1 - y0, c0, c1, 0, 0, 0, 0.02, 0.12));
  }
  return {
    fileName: 'elliptic_test.vsp3',
    vehicleName: 'EllipticTest',
    vspVersion: '3.57.1',
    bbox: { xMin: 0, xLen: 4, yMin: -halfSpan, yLen: halfSpan * 2, zMin: -0.5, zLen: 1 },
    geoms: [
      {
        id: 'w1',
        name: 'MainWing',
        typeName: 'Wing',
        rawTypeName: 'Wing',
        role: 'wing',
        parentId: 'NONE',
        xform: { x: 0, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: true,
        bbox: { xMin: 0, xLen: 4, yMin: -halfSpan, yLen: halfSpan * 2, zMin: -0.5, zLen: 1 },
        tessU: 16,
        tessW: 16,
        wingRootCurve: makeAirfoil(0.02, 0.12),
        wingSections,
      },
    ],
  };
}

function makeTransportModel(): ParsedVsp3Model {
  return {
    fileName: 'transport_test.vsp3',
    vehicleName: 'TransportTest',
    vspVersion: '3.57.1',
    bbox: { xMin: 0, xLen: 50, yMin: -24, yLen: 48, zMin: -3, zLen: 15 },
    geoms: [
      {
        id: 'fus',
        name: 'Fuselage',
        typeName: 'Fuselage',
        rawTypeName: 'Fuselage',
        role: 'fuselage',
        parentId: 'NONE',
        xform: { x: 0, y: 0, z: 0, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: false,
        bbox: { xMin: 0, xLen: 50, yMin: -2.5, yLen: 5, zMin: -2.5, zLen: 5 },
        tessU: 20,
        tessW: 20,
      },
      {
        id: 'wing',
        name: 'MainWing',
        typeName: 'Wing',
        rawTypeName: 'Wing',
        role: 'wing',
        parentId: 'fus',
        xform: { x: 18, y: 0, z: -1, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: true,
        bbox: { xMin: 18, xLen: 14, yMin: -24, yLen: 48, zMin: -1, zLen: 3 },
        tessU: 16,
        tessW: 16,
        wingRootCurve: makeAirfoil(0.02, 0.13),
        wingSections: [
          makeWingSection(8, 7.5, 5.0, 28, -1, 5, 0.02, 0.13),
          makeWingSection(16, 5.0, 1.8, 30, -3, 5, 0.015, 0.10),
        ],
      },
      {
        id: 'hstab',
        name: 'HorizontalTail',
        typeName: 'Wing',
        rawTypeName: 'Wing',
        role: 'hstab',
        parentId: 'fus',
        xform: { x: 43, y: 0, z: 0.5, rxDeg: 0, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: true,
        bbox: { xMin: 43, xLen: 5, yMin: -8, yLen: 16, zMin: 0.5, zLen: 1 },
        tessU: 10,
        tessW: 10,
        wingRootCurve: makeAirfoil(0, 0.10),
        wingSections: [makeWingSection(8, 4.2, 1.6, 26, 0, 5, 0, 0.10)],
      },
      {
        id: 'vstab',
        name: 'VerticalTail',
        typeName: 'Wing',
        rawTypeName: 'Wing',
        role: 'vstab',
        parentId: 'fus',
        xform: { x: 41, y: 0, z: 2.0, rxDeg: 90, ryDeg: 0, rzDeg: 0, scale: 1 },
        symPlanarXZ: false,
        bbox: { xMin: 41, xLen: 7, yMin: -0.5, yLen: 1, zMin: 2, zLen: 9 },
        tessU: 10,
        tessW: 10,
        wingRootCurve: makeAirfoil(0, 0.10),
        wingSections: [makeWingSection(9, 6.2, 2.4, 34, 0, 0, 0, 0.10)],
      },
    ],
  };
}

function makeVariant(components: Array<{ name: string; wet: number; f: number; cd0: number }>): ModelVariantData {
  const totalWet = components.reduce((s, c) => s + c.wet, 0);
  const totalF = components.reduce((s, c) => s + c.f, 0);
  const totalCd0 = components.reduce((s, c) => s + c.cd0, 0);
  return {
    prefix: 'test',
    comp_geom: {
      totals: { name: 'Totals', theo_area_m2: totalWet, wet_area_m2: totalWet, theo_vol_m3: 100, wet_vol_m3: 100 },
      components: components.map((c) => ({
        name: c.name,
        theo_area_m2: c.wet,
        wet_area_m2: c.wet,
        theo_vol_m3: 10,
        wet_vol_m3: 10,
      })),
    },
    parasite_drag: {
      conditions: { mach: 0.8, altitude_m: 10668, vinf_m_s: 237, s_ref_m2: 200 },
      totals: { f_m2: totalF, cd0_form: totalCd0 },
      components: components.map((c) => ({
        name: c.name,
        s_wet_m2: c.wet,
        ff: 1.2,
        re: 1e7,
        cf: 0.0025,
        q: 1,
        f_m2: c.f,
        cd0: c.cd0,
        pct_total: totalF > 0 ? (c.f / totalF) * 100 : 0,
      })),
    },
    polar_m080: [],
  };
}

test('spanwiseAero: elliptic wing approaches Oswald e >= 0.99 and finite CL/CDi', () => {
  const model = makeEllipticWingModel();
  const res = computeSpanwiseLiftDistribution(model, 4, 0.3);
  assert.ok(res !== null);
  assert.ok(res.oswaldE >= 0.99 && res.oswaldE <= 1.0, `Expected e near 1.0, got ${res.oswaldE}`);
  assert.ok(res.totalCL > 0);
  assert.ok(res.totalCDi > 0);
  assert.equal(res.stations.length, 18);
});

test('spanwiseAero: swept tapered wing yields finite e in (0, 1.0]', () => {
  const model = makeTransportModel();
  const res = computeSpanwiseLiftDistribution(model, 3, 0.8);
  assert.ok(res !== null);
  assert.ok(res.oswaldE > 0.5 && res.oswaldE <= 1.0);
  assert.ok(res.stallOnsetEta >= 0 && res.stallOnsetEta <= 1);
});

test('missionPerf: Breguet range matches hand-checked formula across fuels', () => {
  const jet = FUEL_PRESETS.find((f) => f.id === 'jet-a1')!;
  const res = computeBreguetMission({
    fuelPresetId: 'jet-a1',
    fuelVolumeM3: 50,
    dryMassTonnes: 120,
    cruiseLod: 18,
    cruiseVelocityMS: 237,
    tsfcKgPerNh: jet.defaultTsfcKgPerNh,
  });
  const fuelKg = 50 * jet.densityKgM3;
  const ctPerSec = (jet.defaultTsfcKgPerNh / 3600) * 9.80665;
  const expectedKm = (237 * (18 / ctPerSec) * Math.log((120000 + fuelKg) / 120000)) / 1000;
  assert.ok(Math.abs(res.rangeKm - expectedKm) < 1e-6);
  assert.ok(Math.abs(res.totalCo2Tonnes - (fuelKg * jet.co2KgPerKgFuel) / 1000) < 1e-6);

  const lh2 = computeBreguetMission({
    fuelPresetId: 'lh2',
    fuelVolumeM3: 50,
    dryMassTonnes: 120,
    cruiseLod: 18,
    cruiseVelocityMS: 237,
    tsfcKgPerNh: 0.022,
  });
  assert.equal(lh2.totalCo2Tonnes, 0);
  assert.ok(lh2.fuelMassTonnes < res.fuelMassTonnes);
});

test('missionPerf: Payload-Range envelope points are monotonically ordered', () => {
  const env = buildPayloadRangeEnvelope({
    fuelPresetId: 'lng',
    oewTonnes: 95,
    maxPayloadTonnes: 45,
    maxFuelVolM3: 110,
    mtowTonnes: 175,
    cruiseLod: 17.5,
    cruiseVelocityMS: 237,
    tsfcKgPerNh: 0.053,
  });
  assert.equal(env.points.length, 4);
  assert.equal(env.points[0].rangeNm, 0);
  assert.ok(env.harmonicRangeNm > 0);
  assert.ok(env.maxFuelRangeNm >= env.harmonicRangeNm);
  assert.ok(env.ferryRangeNm >= env.maxFuelRangeNm);
});

test('transonicAero: Korn equation M_dd decreases with thickness, increases with sweep, and triggers wave drag above M_crit', () => {
  const thin = estimateTransonicMdd({ sweepC4Deg: 28, avgThicknessRatio: 0.10, cruiseCl: 0.48, cruiseMach: 0.8 });
  const thick = estimateTransonicMdd({ sweepC4Deg: 28, avgThicknessRatio: 0.15, cruiseCl: 0.48, cruiseMach: 0.8 });
  const swept = estimateTransonicMdd({ sweepC4Deg: 35, avgThicknessRatio: 0.12, cruiseCl: 0.48, cruiseMach: 0.8 });
  const unswept = estimateTransonicMdd({ sweepC4Deg: 5, avgThicknessRatio: 0.12, cruiseCl: 0.48, cruiseMach: 0.8 });

  assert.ok(thin.mDd > thick.mDd);
  assert.ok(swept.mDd > unswept.mDd);

  const sub = estimateTransonicMdd({ sweepC4Deg: 30, avgThicknessRatio: 0.10, cruiseCl: 0.45, cruiseMach: 0.6 });
  assert.equal(sub.estWaveDragCounts, 0);
  assert.equal(sub.status, 'subcritical');

  const high = estimateTransonicMdd({ sweepC4Deg: 10, avgThicknessRatio: 0.15, cruiseCl: 0.6, cruiseMach: 0.88 });
  assert.ok(high.estWaveDragCounts > 0);
  assert.equal(high.status, 'wave_drag_rise');
});

test('solverResiduals: aggregates duplicate symmetric rows cleanly', () => {
  const solver = makeVariant([
    { name: 'Nacelles_CF6_80C2_Twin', wet: 42, f: 0.12, cd0: 0.0006 },
    { name: 'Nacelles_CF6_80C2_Twin', wet: 42, f: 0.12, cd0: 0.0006 },
    { name: 'Fuselage', wet: 500, f: 1.5, cd0: 0.0075 },
  ]);
  const est = makeVariant([
    { name: 'Nacelles_CF6_80C2_Twin', wet: 84, f: 0.24, cd0: 0.0012 },
    { name: 'Fuselage', wet: 620, f: 1.9, cd0: 0.0095 },
  ]);
  const res = computeSolverResiduals(solver, est, 15);
  assert.equal(res.rows.length, 2);
  const nac = res.rows.find((r) => r.name === 'Nacelles_CF6_80C2_Twin')!;
  assert.equal(nac.solverSwet, 84);
  assert.equal(nac.swetDeltaPct, 0);
  assert.equal(nac.flagged, false);

  const fus = res.rows.find((r) => r.name === 'Fuselage')!;
  assert.equal(fus.flagged, true);
  assert.equal(res.flaggedCount, 1);
});

test('certificationRules: ADG IV boundary and custom box overrides', () => {
  const adg4 = getRulePackById('adg-iv');
  const pass = evaluateRulePack(adg4, { spanM: 52.12, heightM: 18.29, lengthM: 60.0 });
  assert.equal(pass.allPass, true);

  const fail = evaluateRulePack(adg4, { spanM: 52.13, heightM: 18.29, lengthM: 60.0 });
  assert.equal(fail.allPass, false);
  assert.equal(fail.axes.find((a) => a.axis === 'span')?.pass, false);

  const custom = getRulePackById('custom', { maxSpanM: 12.5, maxHeightM: 4.0, maxLengthM: 15.0 });
  assert.equal(custom.maxSpanM, 12.5);
  const cEval = evaluateRulePack(custom, { spanM: 12.0, heightM: 4.5, lengthM: 14.0 });
  assert.equal(cEval.allPass, false);
  assert.equal(cEval.axes.find((a) => a.axis === 'height')?.pass, false);
});

test('stabilityAnalyzer: static margin shifts aft and turns unstable when payload moves far aft', () => {
  const model = makeTransportModel();
  const preset = MASS_PRESETS.find((p) => p.id === 'narrowbody')!;
  const fwd = analyzeStability(model, preset, { payloadTonnes: 45, fuelFillPct: 30, payloadLocPct: 25 });
  const aft = analyzeStability(model, preset, { payloadTonnes: 45, fuelFillPct: 30, payloadLocPct: 92 });

  assert.ok(fwd.staticMarginPct !== null && aft.staticMarginPct !== null);
  assert.ok(fwd.staticMarginPct > aft.staticMarginPct, 'Moving payload aft must decrease static margin');
  assert.ok(aft.loadedCgM > fwd.loadedCgM);
  assert.ok(aft.staticMarginPct < 5);
});

test('paretoAnalyzer: mixed min/max dominance flags optimal frontier accurately', () => {
  const rows: TradeStudyModelRow[] = [
    { id: 'a', label: 'LowDrag-MidLD', origin: 'archive', metrics: { f_m2: 4.0, peak_lod: 17 } },
    { id: 'b', label: 'Balanced-Opt', origin: 'archive', metrics: { f_m2: 4.5, peak_lod: 19 } },
    { id: 'c', label: 'Dominated', origin: 'overlay', metrics: { f_m2: 5.0, peak_lod: 16 } },
    { id: 'd', label: 'HighLD-HighDrag', origin: 'estimate', metrics: { f_m2: 5.5, peak_lod: 20 } },
  ];
  const res = computeParetoFrontier(rows, 'f_m2', 'peak_lod');
  assert.equal(res.frontier.length, 3);
  assert.equal(res.points.find((p) => p.row.id === 'c')?.optimal, false);
  assert.equal(res.points.find((p) => p.row.id === 'a')?.optimal, true);
  assert.equal(res.points.find((p) => p.row.id === 'b')?.optimal, true);
  assert.equal(res.points.find((p) => p.row.id === 'd')?.optimal, true);
});

test('vspscriptGenerator: emits valid OpenVSP pipeline calls', () => {
  const script = generateOpenVspRunScript({
    vsp3FileName: 'my_concept',
    mach: 0.78,
    altitudeM: 10668,
    sRefM2: 240,
    bRefM: 48,
    cRefM: 5.2,
  });
  assert.ok(script.includes('ReadVSPFile( "my_concept.vsp3" );'));
  assert.ok(script.includes('ExecAnalysis( "CompGeom" );'));
  assert.ok(script.includes('ExecAnalysis( "ParasiteDrag" );'));
  assert.ok(script.includes('ExecAnalysis( "VSPAEROSweep" );'));
  assert.ok(script.includes('SetDoubleAnalysisInput( "VSPAEROSweep", "Sref", { 240.00 } );'));
});
