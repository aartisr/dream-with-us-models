/**
 * Conceptual Class-I Mass, CG, Tail Volume Coefficients (Vh, Vv), Neutral Point,
 * and Static Margin estimator directly from parsed OpenVSP .vsp3 geometry.
 *
 * Tagged explicitly as a preliminary conceptual estimate — replace with OEM weights
 * and CFD/wind-tunnel derivatives for certification.
 */

import type { ParsedVsp3Model, VspGeomNode } from '../types/vsp3';

export type AircraftClassPresetId =
  | 'widebody-freighter'
  | 'narrowbody'
  | 'regional-turboprop'
  | 'uav-glider'
  | 'custom';

export interface MassPreset {
  id: AircraftClassPresetId;
  label: string;
  fuselageKgPerM2: number;
  wingKgPerM2: number;
  tailKgPerM2: number;
  nacelleUnitKg: number;
  tankShellKgPerM3: number;
  fuelDensityKgPerM3: number;
  defaultPayloadTonnes: number;
  defaultFuelFillPct: number;
  defaultPayloadLocPct: number;
}

export const MASS_PRESETS: MassPreset[] = [
  {
    id: 'widebody-freighter',
    label: 'Widebody Freighter',
    fuselageKgPerM2: 46,
    wingKgPerM2: 52,
    tailKgPerM2: 34,
    nacelleUnitKg: 4800,
    tankShellKgPerM3: 68,
    fuelDensityKgPerM3: 422, // LNG default
    defaultPayloadTonnes: 48,
    defaultFuelFillPct: 85,
    defaultPayloadLocPct: 48,
  },
  {
    id: 'narrowbody',
    label: 'Narrowbody Airliner',
    fuselageKgPerM2: 38,
    wingKgPerM2: 44,
    tailKgPerM2: 28,
    nacelleUnitKg: 2800,
    tankShellKgPerM3: 55,
    fuelDensityKgPerM3: 804, // Jet-A1
    defaultPayloadTonnes: 18,
    defaultFuelFillPct: 80,
    defaultPayloadLocPct: 47,
  },
  {
    id: 'regional-turboprop',
    label: 'Regional Turboprop',
    fuselageKgPerM2: 28,
    wingKgPerM2: 32,
    tailKgPerM2: 22,
    nacelleUnitKg: 1100,
    tankShellKgPerM3: 45,
    fuelDensityKgPerM3: 804,
    defaultPayloadTonnes: 7,
    defaultFuelFillPct: 75,
    defaultPayloadLocPct: 46,
  },
  {
    id: 'uav-glider',
    label: 'UAV / Glider',
    fuselageKgPerM2: 8,
    wingKgPerM2: 10,
    tailKgPerM2: 7,
    nacelleUnitKg: 25,
    tankShellKgPerM3: 18,
    fuelDensityKgPerM3: 750,
    defaultPayloadTonnes: 0.08,
    defaultFuelFillPct: 70,
    defaultPayloadLocPct: 42,
  },
];

export interface ComponentMassItem {
  id: string;
  name: string;
  role: string;
  massKg: number;
  xCgM: number;
  zCgM: number;
  areaOrVolLabel: string;
}

export interface WingPlanformSummary {
  areaM2: number;
  spanM: number;
  macM: number;
  xMacLeM: number;
  xAcM: number;
  aspectRatio: number;
}

export interface TailVolumeSummary {
  hasHstab: boolean;
  sHM2: number;
  lHM: number;
  vh: number;
  hasVstab: boolean;
  sVM2: number;
  lVM: number;
  vv: number;
}

export interface StabilityResult {
  fuselageXMinM: number;
  fuselageLengthM: number;
  items: ComponentMassItem[];
  oewKg: number;
  fuelCapacityKg: number;
  fuelMassKg: number;
  payloadKg: number;
  mtowKg: number;
  emptyCgM: number;
  loadedCgM: number;
  fuelCgM: number;
  payloadCgM: number;
  geometricCentroidM: number;
  wing: WingPlanformSummary | null;
  tails: TailVolumeSummary;
  neutralPointM: number | null;
  staticMarginPct: number | null;
  emptyStaticMarginPct: number | null;
  stabilityStatus: 'healthy' | 'relaxed' | 'unstable' | 'overstable' | 'unavailable';
  statusLabel: string;
  notes: string[];
}

function approxGeomCentroidX(g: VspGeomNode): { x: number; z: number } {
  const cx = g.bbox.xLen > 0 ? g.bbox.xMin + g.bbox.xLen * 0.5 : g.xform.x;
  const cz = g.bbox.zLen > 0 ? g.bbox.zMin + g.bbox.zLen * 0.5 : g.xform.z;
  return { x: cx, z: cz };
}

function approxFuselageAreaVol(g: VspGeomNode): { areaM2: number; volM3: number; xCgM: number; zCgM: number } {
  const stations = g.fuselageStations;
  if (!stations || stations.length < 2) {
    const L = Math.max(0.1, g.bbox.xLen);
    const W = Math.max(0.1, g.bbox.yLen);
    const H = Math.max(0.1, g.bbox.zLen);
    const r = 0.25 * (W + H);
    return {
      areaM2: Math.PI * r * Math.sqrt(r * r + L * L) * 1.4,
      volM3: Math.PI * r * r * L * 0.65,
      xCgM: g.bbox.xMin + L * 0.48,
      zCgM: g.bbox.zMin + H * 0.5,
    };
  }

  let area = 0;
  let vol = 0;
  let mx = 0;
  let mz = 0;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const x0 = g.xform.x + a.xLocPct * a.refLength;
    const x1 = g.xform.x + b.xLocPct * b.refLength;
    const dx = Math.abs(x1 - x0);
    if (dx < 1e-5) continue;

    const z0 = g.xform.z + a.zLocPct * a.refLength;
    const z1 = g.xform.z + b.zLocPct * b.refLength;

    const rA0 = 0.5 * a.width;
    const rB0 = 0.5 * a.height;
    const rA1 = 0.5 * b.width;
    const rB1 = 0.5 * b.height;

    const area0 = Math.PI * rA0 * rB0 * (a.curveType === 'SuperEllipse' ? 1.08 : 1.0);
    const area1 = Math.PI * rA1 * rB1 * (b.curveType === 'SuperEllipse' ? 1.08 : 1.0);
    const dV = (dx / 3) * (area0 + area1 + Math.sqrt(Math.max(0, area0 * area1)));

    // Ramanujan ellipse perimeter approximation
    const p0 = Math.PI * (3 * (rA0 + rB0) - Math.sqrt(Math.max(0, (3 * rA0 + rB0) * (rA0 + 3 * rB0))));
    const p1 = Math.PI * (3 * (rA1 + rB1) - Math.sqrt(Math.max(0, (3 * rA1 + rB1) * (rA1 + 3 * rB1))));
    area += 0.5 * (p0 + p1) * dx;
    vol += dV;
    mx += 0.5 * (x0 + x1) * dV;
    mz += 0.5 * (z0 + z1) * dV;
  }

  return {
    areaM2: Math.max(0.1, area),
    volM3: Math.max(0.01, vol),
    xCgM: vol > 1e-5 ? mx / vol : g.xform.x + g.bbox.xLen * 0.5,
    zCgM: vol > 1e-5 ? mz / vol : g.xform.z,
  };
}

function analyzeWingNode(g: VspGeomNode): {
  areaM2: number;
  spanM: number;
  macM: number;
  xMacLeM: number;
  xCgM: number;
  zCgM: number;
} {
  const mult = g.symPlanarXZ ? 2 : 1;
  const sections = g.wingSections;
  if (!sections || sections.length === 0) {
    const area = Math.max(0.1, g.bbox.xLen * g.bbox.yLen * 0.55);
    return {
      areaM2: area,
      spanM: Math.max(0.1, g.bbox.yLen),
      macM: Math.max(0.1, area / Math.max(0.1, g.bbox.yLen)),
      xMacLeM: g.bbox.xMin + g.bbox.xLen * 0.25,
      xCgM: g.bbox.xMin + g.bbox.xLen * 0.42,
      zCgM: g.bbox.zMin + g.bbox.zLen * 0.5,
    };
  }

  let halfArea = 0;
  let halfSpan = 0;
  let macWeighted = 0;
  let xLeWeighted = 0;
  let xCgWeighted = 0;
  let zWeighted = 0;

  let curX = g.xform.x;
  let curZ = g.xform.z;

  for (const s of sections) {
    const b = Math.max(0, s.projectedSpan > 0 ? s.projectedSpan : s.span);
    const cr = Math.max(0.01, s.rootChord);
    const ct = Math.max(0.01, s.tipChord);
    const sArea = 0.5 * (cr + ct) * b;
    const lam = ct / cr;
    const segMac = (2 / 3) * cr * ((1 + lam + lam * lam) / (1 + lam));
    const sweepRad = (s.sweepDeg * Math.PI) / 180;
    const dihRad = (s.dihedralDeg * Math.PI) / 180;
    const dxSweep = Math.tan(sweepRad) * b;
    const dz = Math.sin(dihRad) * s.span;

    const segYFrac = (1 + 2 * lam) / (3 * (1 + lam));
    const segXLe = curX + dxSweep * segYFrac;
    const segXCg = segXLe + 0.42 * segMac;
    const segZ = curZ + dz * segYFrac;

    halfArea += sArea;
    halfSpan += b;
    macWeighted += segMac * sArea;
    xLeWeighted += segXLe * sArea;
    xCgWeighted += segXCg * sArea;
    zWeighted += segZ * sArea;

    curX += dxSweep;
    curZ += dz;
  }

  const areaM2 = Math.max(0.1, halfArea * mult);
  const spanM = Math.max(0.1, halfSpan * mult);
  const macM = halfArea > 1e-5 ? macWeighted / halfArea : areaM2 / spanM;
  const xMacLeM = halfArea > 1e-5 ? xLeWeighted / halfArea : g.xform.x;
  const xCgM = halfArea > 1e-5 ? xCgWeighted / halfArea : g.xform.x + macM * 0.42;
  const zCgM = halfArea > 1e-5 ? zWeighted / halfArea : g.xform.z;

  return { areaM2, spanM, macM, xMacLeM, xCgM, zCgM };
}

function pickPrimaryRole(geoms: VspGeomNode[], role: VspGeomNode['role']): VspGeomNode | undefined {
  const candidates = geoms.filter((g) => g.role === role);
  if (candidates.length === 0) return undefined;
  return candidates.sort((a, b) => {
    const sa = a.bbox.xLen * a.bbox.yLen + a.bbox.zLen * a.bbox.xLen;
    const sb = b.bbox.xLen * b.bbox.yLen + b.bbox.zLen * b.bbox.xLen;
    return sb - sa;
  })[0];
}

export function analyzeStability(
  model: ParsedVsp3Model,
  preset: MassPreset,
  options?: {
    payloadTonnes?: number;
    fuelFillPct?: number;
    payloadLocPct?: number;
  }
): StabilityResult {
  const payloadKg = Math.max(0, (options?.payloadTonnes ?? preset.defaultPayloadTonnes) * 1000);
  const fuelFillFrac = Math.min(1, Math.max(0, (options?.fuelFillPct ?? preset.defaultFuelFillPct) / 100));
  const payloadLocFrac = Math.min(0.95, Math.max(0.05, (options?.payloadLocPct ?? preset.defaultPayloadLocPct) / 100));

  const fuselageNode = pickPrimaryRole(model.geoms, 'fuselage');
  const fuselageXMinM = fuselageNode ? fuselageNode.bbox.xMin : model.bbox.xMin;
  const fuselageLengthM = Math.max(1, fuselageNode ? fuselageNode.bbox.xLen : model.bbox.xLen);

  const items: ComponentMassItem[] = [];
  let totalFuelVolM3 = 0;
  let fuelVolMomentX = 0;
  let geomVolSum = 0;
  let geomVolMomentX = 0;

  let mainWingSummary: WingPlanformSummary | null = null;
  const mainWingNode = pickPrimaryRole(model.geoms, 'wing');
  const hstabNode = pickPrimaryRole(model.geoms, 'hstab');
  const vstabNode = pickPrimaryRole(model.geoms, 'vstab');

  for (const g of model.geoms) {
    if (g.role === 'fuselage' || g.role === 'fairing' || g.role === 'cryo_tank') {
      const av = approxFuselageAreaVol(g);
      const mult = g.symPlanarXZ ? 2 : 1;
      const area = av.areaM2 * mult;
      const vol = av.volM3 * mult;
      geomVolSum += vol;
      geomVolMomentX += av.xCgM * vol;

      if (g.role === 'cryo_tank') {
        totalFuelVolM3 += vol;
        fuelVolMomentX += av.xCgM * vol;
        items.push({
          id: g.id,
          name: g.name,
          role: 'Tank Shell',
          massKg: vol * preset.tankShellKgPerM3,
          xCgM: av.xCgM,
          zCgM: av.zCgM,
          areaOrVolLabel: `${vol.toFixed(1)} m³`,
        });
      } else {
        const density = g.role === 'fairing' ? preset.fuselageKgPerM2 * 0.48 : preset.fuselageKgPerM2;
        items.push({
          id: g.id,
          name: g.name,
          role: g.role === 'fairing' ? 'Fairing' : 'Fuselage',
          massKg: area * density,
          xCgM: av.xCgM,
          zCgM: av.zCgM,
          areaOrVolLabel: `${area.toFixed(0)} m²`,
        });
      }
    } else if (g.role === 'wing' || g.role === 'hstab' || g.role === 'vstab') {
      const w = analyzeWingNode(g);
      const isMain = mainWingNode?.id === g.id;
      const density = isMain ? preset.wingKgPerM2 : preset.tailKgPerM2;
      const estVol = w.areaM2 * w.macM * 0.08;
      geomVolSum += estVol;
      geomVolMomentX += w.xCgM * estVol;

      if (isMain) {
        mainWingSummary = {
          areaM2: w.areaM2,
          spanM: w.spanM,
          macM: w.macM,
          xMacLeM: w.xMacLeM,
          xAcM: w.xMacLeM + 0.25 * w.macM,
          aspectRatio: (w.spanM * w.spanM) / Math.max(0.1, w.areaM2),
        };
      }

      items.push({
        id: g.id,
        name: g.name,
        role: g.role === 'wing' ? 'Wing' : g.role === 'hstab' ? 'H-Stab' : 'V-Stab',
        massKg: w.areaM2 * density,
        xCgM: w.xCgM,
        zCgM: w.zCgM,
        areaOrVolLabel: `${w.areaM2.toFixed(1)} m²`,
      });
    } else if (g.role === 'nacelle') {
      const c = approxGeomCentroidX(g);
      const count = g.symPlanarXZ ? 2 : 1;
      items.push({
        id: g.id,
        name: g.name,
        role: count === 2 ? 'Nacelles (×2)' : 'Nacelle',
        massKg: preset.nacelleUnitKg * count,
        xCgM: c.x,
        zCgM: c.z,
        areaOrVolLabel: `${count} unit${count > 1 ? 's' : ''}`,
      });
    } else {
      const c = approxGeomCentroidX(g);
      const proxyArea = Math.max(0.2, g.bbox.xLen * Math.max(g.bbox.yLen, g.bbox.zLen));
      items.push({
        id: g.id,
        name: g.name,
        role: 'Component',
        massKg: proxyArea * preset.tailKgPerM2 * 0.4,
        xCgM: c.x,
        zCgM: c.z,
        areaOrVolLabel: `${proxyArea.toFixed(1)} m²`,
      });
    }
  }

  // Fallback fuel volume in wing box when no dedicated cryo tank exists
  if (totalFuelVolM3 < 0.5 && mainWingSummary) {
    const wingFuelVol = mainWingSummary.areaM2 * mainWingSummary.macM * 0.055;
    totalFuelVolM3 = wingFuelVol;
    fuelVolMomentX = (mainWingSummary.xMacLeM + 0.45 * mainWingSummary.macM) * wingFuelVol;
  }

  const fuelCapacityKg = totalFuelVolM3 * preset.fuelDensityKgPerM3;
  const fuelMassKg = fuelCapacityKg * fuelFillFrac;
  const fuelCgM = totalFuelVolM3 > 1e-5 ? fuelVolMomentX / totalFuelVolM3 : fuselageXMinM + fuselageLengthM * 0.48;
  const payloadCgM = fuselageXMinM + fuselageLengthM * payloadLocFrac;

  const oewKg = Math.max(1, items.reduce((s, it) => s + it.massKg, 0));
  const emptyCgM = items.reduce((s, it) => s + it.massKg * it.xCgM, 0) / oewKg;
  const mtowKg = oewKg + fuelMassKg + payloadKg;
  const loadedCgM = (oewKg * emptyCgM + fuelMassKg * fuelCgM + payloadKg * payloadCgM) / Math.max(1, mtowKg);
  const geometricCentroidM = geomVolSum > 1e-5 ? geomVolMomentX / geomVolSum : fuselageXMinM + fuselageLengthM * 0.5;

  // Tail Volume Coefficients (Raymer)
  let sHM2 = 0;
  let lHM = 0;
  let vh = 0;
  if (mainWingSummary && hstabNode) {
    const hs = analyzeWingNode(hstabNode);
    sHM2 = hs.areaM2;
    const xAcH = hs.xMacLeM + 0.25 * hs.macM;
    lHM = Math.max(0.1, xAcH - mainWingSummary.xAcM);
    vh = (sHM2 * lHM) / Math.max(0.1, mainWingSummary.areaM2 * mainWingSummary.macM);
  }

  let sVM2 = 0;
  let lVM = 0;
  let vv = 0;
  if (mainWingSummary && vstabNode) {
    const vs = analyzeWingNode(vstabNode);
    sVM2 = vs.areaM2;
    const xAcV = vs.xMacLeM + 0.25 * vs.macM;
    lVM = Math.max(0.1, xAcV - mainWingSummary.xAcM);
    vv = (sVM2 * lVM) / Math.max(0.1, mainWingSummary.areaM2 * mainWingSummary.spanM);
  }

  let neutralPointM: number | null = null;
  let staticMarginPct: number | null = null;
  let emptyStaticMarginPct: number | null = null;
  let stabilityStatus: StabilityResult['stabilityStatus'] = 'unavailable';
  let statusLabel = 'Requires main wing and horizontal tail';
  const notes: string[] = [
    'Conceptual Class-I mass & balance estimate — replace with OEM weights for certification.',
  ];

  if (mainWingSummary && hstabNode && lHM > 0.1) {
    const etaH = 0.9;
    const downwashTerm = 1 - 0.35; // Typical subsonic (1 - dε/dα)
    const liftSlopeRatio = 0.92; // a_h / a_w
    const fuselageShiftM = -0.06 * mainWingSummary.macM; // slight destabilizing body shift
    neutralPointM =
      mainWingSummary.xAcM +
      fuselageShiftM +
      etaH * vh * liftSlopeRatio * downwashTerm * mainWingSummary.macM;

    staticMarginPct = ((neutralPointM - loadedCgM) / mainWingSummary.macM) * 100;
    emptyStaticMarginPct = ((neutralPointM - emptyCgM) / mainWingSummary.macM) * 100;

    if (staticMarginPct < 0) {
      stabilityStatus = 'unstable';
      statusLabel = 'Statically unstable (CG aft of NP)';
    } else if (staticMarginPct < 5) {
      stabilityStatus = 'relaxed';
      statusLabel = 'Relaxed / FBW margin (0–5% MAC)';
    } else if (staticMarginPct <= 20) {
      stabilityStatus = 'healthy';
      statusLabel = 'Healthy positive stability';
    } else {
      stabilityStatus = 'overstable';
      statusLabel = 'Over-stable (elevated trim drag)';
    }
  } else {
    notes.push('Longitudinal neutral point skipped because no paired wing and horizontal stabilizer were detected.');
  }

  return {
    fuselageXMinM,
    fuselageLengthM,
    items: items.sort((a, b) => b.massKg - a.massKg),
    oewKg,
    fuelCapacityKg,
    fuelMassKg,
    payloadKg,
    mtowKg,
    emptyCgM,
    loadedCgM,
    fuelCgM,
    payloadCgM,
    geometricCentroidM,
    wing: mainWingSummary,
    tails: {
      hasHstab: Boolean(hstabNode),
      sHM2,
      lHM,
      vh,
      hasVstab: Boolean(vstabNode),
      sVM2,
      lVM,
      vv,
    },
    neutralPointM,
    staticMarginPct,
    emptyStaticMarginPct,
    stabilityStatus,
    statusLabel,
    notes,
  };
}
