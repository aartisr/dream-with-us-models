/**
 * Deterministic client-side OpenVSP (.vsp3) geometry, parasite drag, and polar analyzer.
 * Computes honest physics-based estimates directly from parsed XML stations, airfoils,
 * pods, ellipsoids, and stacks — and also parses optional OpenVSP CSV/.polar sidecar files.
 */

import type {
  CompGeomEntry,
  ModelVariantData,
  ParasiteComponent,
  PolarPoint,
} from '../types/aero';
import type {
  AeroPartRole,
  FuselageStation,
  ParsedVsp3Model,
  VspGeomNode,
} from '../types/vsp3';

const DEG2RAD = Math.PI / 180;
const GAMMA_AIR = 1.4;
const R_AIR = 287.05287;

export interface FlightCondition {
  id: string;
  label: string;
  mach: number;
  altitude_m: number;
}

export const FLIGHT_CONDITION_PRESETS: readonly FlightCondition[] = [
  { id: 'transonic', label: 'Cruise · M 0.80 · FL370', mach: 0.8, altitude_m: 11278 },
  { id: 'regional', label: 'Regional · M 0.72 · FL300', mach: 0.72, altitude_m: 9144 },
  { id: 'turboprop', label: 'Subsonic · M 0.45 · FL150', mach: 0.45, altitude_m: 4572 },
  { id: 'ga', label: 'Low-Speed · M 0.25 · 3,000 m', mach: 0.25, altitude_m: 3000 },
  { id: 'sl', label: 'Sea Level · M 0.15 · 0 m', mach: 0.15, altitude_m: 0 },
];

export interface AtmosphereState {
  tempK: number;
  pressurePa: number;
  densityKgM3: number;
  speedOfSoundMS: number;
  viscosityPaS: number;
  vinfMS: number;
}

export function computeIsaAtmosphere(altitudeM: number, mach: number): AtmosphereState {
  const h = Math.max(0, Math.min(20000, altitudeM));
  const T0 = 288.15;
  const P0 = 101325;
  const g0 = 9.80665;
  const L = 0.0065;

  let tempK: number;
  let pressurePa: number;

  if (h <= 11000) {
    tempK = T0 - L * h;
    pressurePa = P0 * Math.pow(tempK / T0, g0 / (L * R_AIR));
  } else {
    const T11 = T0 - L * 11000;
    const P11 = P0 * Math.pow(T11 / T0, g0 / (L * R_AIR));
    tempK = T11;
    pressurePa = P11 * Math.exp((-g0 * (h - 11000)) / (R_AIR * T11));
  }

  const densityKgM3 = pressurePa / (R_AIR * tempK);
  const speedOfSoundMS = Math.sqrt(GAMMA_AIR * R_AIR * tempK);
  const viscosityPaS = (1.458e-6 * Math.pow(tempK, 1.5)) / (tempK + 110.4);
  const vinfMS = Math.max(1, mach * speedOfSoundMS);

  return { tempK, pressurePa, densityKgM3, speedOfSoundMS, viscosityPaS, vinfMS };
}

export interface WingPlanformSummary {
  wingName: string;
  sRefM2: number;
  spanM: number;
  aspectRatio: number;
  macM: number;
  rootChordM: number;
  tipChordM: number;
  taperRatio: number;
  sweepC4Deg: number;
  avgDihedralDeg: number;
  avgThicknessRatio: number;
  avgCamber: number;
  twistDeltaDeg: number;
  symmetric: boolean;
}

export interface DiagnosticCheck {
  id: string;
  severity: 'ok' | 'warn';
  title: string;
  detail: string;
}

export interface ComponentGeometryAudit {
  id: string;
  name: string;
  typeName: string;
  rawTypeName: string;
  role: AeroPartRole;
  symPlanarXZ: boolean;
  isSubmerged: boolean;
  theo_area_m2: number;
  wet_area_m2: number;
  theo_vol_m3: number;
  wet_vol_m3: number;
  charLengthM: number;
  finenessOrTc: number;
  finenessKind: 'FR' | 't/c';
  xsecCount: number;
  parentId: string;
}

export interface AnalyzedVsp3Result {
  variant: ModelVariantData;
  atmosphere: AtmosphereState;
  flightCondition: FlightCondition;
  componentAudits: ComponentGeometryAudit[];
  wingSummary: WingPlanformSummary | null;
  hasWing: boolean;
  hasCryoTank: boolean;
  peakLod: { aoa_deg: number; lod: number } | null;
  diagnostics: DiagnosticCheck[];
  sourceKind: 'estimated' | 'imported_csv';
  notes: string[];
}

function superEllipseMetrics(
  rx: number,
  rz: number,
  mTop: number,
  nTop: number,
  mBot: number,
  nBot: number,
  samples = 48
): { perimeter: number; area: number } {
  if (rx <= 1e-4 && rz <= 1e-4) return { perimeter: 0, area: 0 };
  let perimeter = 0;
  let area = 0;
  let prevY = 0;
  let prevZ = 0;

  for (let i = 0; i <= samples; i += 1) {
    const theta = (i / samples) * Math.PI * 2;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const m = Math.max(1.0, cosT >= 0 ? mTop : mBot);
    const n = Math.max(1.0, cosT >= 0 ? nTop : nBot);
    const y = rx * Math.sign(sinT) * Math.pow(Math.abs(sinT), 2 / m);
    const z = rz * Math.sign(cosT) * Math.pow(Math.abs(cosT), 2 / n);
    if (i > 0) {
      perimeter += Math.hypot(y - prevY, z - prevZ);
      area += 0.5 * (prevY * z - y * prevZ);
    }
    prevY = y;
    prevZ = z;
  }

  return { perimeter, area: Math.abs(area) };
}

function integrateFuselage(stations: FuselageStation[]): {
  surfaceArea: number;
  volume: number;
  length: number;
  maxArea: number;
} {
  if (stations.length < 2) {
    return { surfaceArea: 0, volume: 0, length: 0, maxArea: 0 };
  }

  const pts = stations.map((s) => {
    const x = s.xLocPct * s.refLength;
    const y = s.yLocPct * s.refLength;
    const z = s.zLocPct * s.refLength;
    const rx = Math.max(0.005, s.width * 0.5);
    const rz = Math.max(0.005, s.height * 0.5);
    const m = superEllipseMetrics(rx, rz, s.superM, s.superN, s.superMBot, s.superNBot, 40);
    return { x, y, z, rx, rz, perimeter: m.perimeter, area: m.area };
  });

  pts.sort((a, b) => a.x - b.x);
  let surfaceArea = 0;
  let volume = 0;
  let maxArea = pts[0].area;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = Math.abs(b.x - a.x);
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const drx = b.rx - a.rx;
    const drz = b.rz - a.rz;
    const ds = Math.hypot(dx, dy, dz, 0.5 * (Math.abs(drx) + Math.abs(drz)));
    surfaceArea += 0.5 * (a.perimeter + b.perimeter) * ds;
    volume += 0.5 * (a.area + b.area) * dx;
    maxArea = Math.max(maxArea, a.area, b.area);
  }

  // End caps if open
  surfaceArea += pts[0].area + pts[pts.length - 1].area;
  const length = Math.max(0.1, pts[pts.length - 1].x - pts[0].x);
  return { surfaceArea, volume, length, maxArea };
}

function integratePod(length: number, fineRatio: number, isCryoTank: boolean): {
  surfaceArea: number;
  volume: number;
  length: number;
  maxArea: number;
} {
  const L = Math.max(0.1, length);
  const FR = Math.max(0.5, fineRatio);
  const maxR = Math.max(0.02, L / FR);
  const steps = 48;

  let surfaceArea = 0;
  let volume = 0;
  let prevX = 0;
  let prevR = 0;

  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const x = u * L;
    let r = 0;
    if (isCryoTank) {
      const domeFrac = Math.min(0.28, (maxR * 1.15) / L);
      if (u < domeFrac) {
        const t = u / domeFrac;
        r = maxR * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2)));
      } else if (u > 1 - domeFrac) {
        const t = (1 - u) / domeFrac;
        r = maxR * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2)));
      } else {
        r = maxR;
      }
    } else {
      r = maxR * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 0.58);
    }
    if (i > 0) {
      const ds = Math.hypot(x - prevX, r - prevR);
      surfaceArea += Math.PI * (prevR + r) * ds;
      volume += ((Math.PI * (x - prevX)) / 3) * (prevR * prevR + prevR * r + r * r);
    }
    prevX = x;
    prevR = r;
  }

  return { surfaceArea, volume, length: L, maxArea: Math.PI * maxR * maxR };
}

function integrateWing(node: VspGeomNode): {
  planformArea: number;
  surfaceArea: number;
  volume: number;
  charLength: number;
  avgTc: number;
  avgCamber: number;
  totalSpan: number;
  sweepC4Deg: number;
  avgDihedralDeg: number;
  rootChord: number;
  tipChord: number;
  mac: number;
  twistDeltaDeg: number;
} {
  const sections = node.wingSections ?? [];
  if (sections.length === 0) {
    const fallbackS = Math.max(0.1, node.bbox.xLen * node.bbox.yLen);
    return {
      planformArea: fallbackS,
      surfaceArea: fallbackS * 2.04,
      volume: fallbackS * 0.1 * Math.max(0.5, node.bbox.xLen * 0.4),
      charLength: Math.max(0.2, node.bbox.xLen),
      avgTc: 0.12,
      avgCamber: 0.01,
      totalSpan: Math.max(0.2, node.bbox.yLen),
      sweepC4Deg: 0,
      avgDihedralDeg: 0,
      rootChord: Math.max(0.2, node.bbox.xLen),
      tipChord: Math.max(0.2, node.bbox.xLen),
      mac: Math.max(0.2, node.bbox.xLen),
      twistDeltaDeg: 0,
    };
  }

  const mult = node.symPlanarXZ ? 2 : 1;
  let halfPlanform = 0;
  let halfSurface = 0;
  let halfVol = 0;
  let halfSpanProj = 0;
  let macNum = 0;
  let tcWeight = 0;
  let camberWeight = 0;
  let sweepWeight = 0;
  let dihedralWeight = 0;

  let prevTc = node.wingRootCurve?.thickChord ?? sections[0].curve.thickChord;
  let prevCamber = node.wingRootCurve?.camber ?? sections[0].curve.camber;

  for (const sec of sections) {
    const bSec = Math.max(0.01, sec.span);
    const cr = Math.max(0.01, sec.rootChord);
    const ct = Math.max(0.01, sec.tipChord);
    const sPanel = 0.5 * (cr + ct) * bSec;
    const tc = 0.5 * (prevTc + sec.curve.thickChord);
    const camb = 0.5 * (prevCamber + sec.curve.camber);
    const lambda = ct / cr;
    const macPanel = (2 / 3) * cr * ((1 + lambda + lambda * lambda) / (1 + lambda));

    halfPlanform += sPanel;
    // Raymer/Torenbeek wetted area approximation for finite airfoil sections
    halfSurface += 2 * sPanel * (1.0 + 0.25 * tc + 0.05 * tc * tc);
    // Airfoil cross-section area ~0.685 * t/c * c^2 integrated linearly across taper
    halfVol += (bSec / 3) * 0.685 * tc * (cr * cr + cr * ct + ct * ct);
    halfSpanProj += sec.projectedSpan > 0 ? sec.projectedSpan : bSec * Math.cos(sec.dihedralDeg * DEG2RAD);
    macNum += macPanel * sPanel;
    tcWeight += tc * sPanel;
    camberWeight += camb * sPanel;
    sweepWeight += sec.sweepDeg * sPanel;
    dihedralWeight += sec.dihedralDeg * sPanel;

    prevTc = sec.curve.thickChord;
    prevCamber = sec.curve.camber;
  }

  const planformArea = halfPlanform * mult;
  const surfaceArea = halfSurface * mult;
  const volume = halfVol * mult;
  const mac = halfPlanform > 0 ? macNum / halfPlanform : sections[0].rootChord;
  const avgTc = halfPlanform > 0 ? tcWeight / halfPlanform : 0.12;
  const avgCamber = halfPlanform > 0 ? camberWeight / halfPlanform : 0;
  const sweepC4Deg = halfPlanform > 0 ? sweepWeight / halfPlanform : 0;
  const avgDihedralDeg = halfPlanform > 0 ? dihedralWeight / halfPlanform : 0;
  const totalSpan = halfSpanProj * mult;
  const rootChord = sections[0].rootChord;
  const tipChord = sections[sections.length - 1].tipChord;
  const twistDeltaDeg = sections[sections.length - 1].twistDeg - sections[0].twistDeg;

  return {
    planformArea,
    surfaceArea,
    volume,
    charLength: Math.max(0.1, mac),
    avgTc: Math.max(0.02, avgTc),
    avgCamber,
    totalSpan: Math.max(0.1, totalSpan),
    sweepC4Deg,
    avgDihedralDeg,
    rootChord,
    tipChord,
    mac,
    twistDeltaDeg,
  };
}

function integrateEllipsoid(a: number, b: number, c: number): { surfaceArea: number; volume: number } {
  const ra = Math.max(0.05, a);
  const rb = Math.max(0.05, b);
  const rc = Math.max(0.05, c);
  const p = 1.6075;
  const surfaceArea =
    4 * Math.PI * Math.pow((Math.pow(ra * rb, p) + Math.pow(ra * rc, p) + Math.pow(rb * rc, p)) / 3, 1 / p);
  const volume = (4 / 3) * Math.PI * ra * rb * rc;
  return { surfaceArea, volume };
}

function isBoxContained(inner: VspGeomNode, outer: VspGeomNode, tol = 0.08): boolean {
  if (inner.id === outer.id) return false;
  const ib = inner.bbox;
  const ob = outer.bbox;
  if (ib.xLen <= 0 || ob.xLen <= 0) return false;
  const innerVol = ib.xLen * ib.yLen * ib.zLen;
  const outerVol = ob.xLen * ob.yLen * ob.zLen;
  if (outerVol <= innerVol * 1.15) return false;

  const ix0 = ib.xMin;
  const ix1 = ib.xMin + ib.xLen;
  const iy0 = ib.yMin;
  const iy1 = ib.yMin + ib.yLen;
  const iz0 = ib.zMin;
  const iz1 = ib.zMin + ib.zLen;

  return (
    ix0 >= ob.xMin - tol &&
    ix1 <= ob.xMin + ob.xLen + tol &&
    iy0 >= ob.yMin - tol &&
    iy1 <= ob.yMin + ob.yLen + tol &&
    iz0 >= ob.zMin - tol &&
    iz1 <= ob.zMin + ob.zLen + tol
  );
}

function computeCfTurbulent(re: number, mach: number): number {
  const safeRe = Math.max(1e4, re);
  const logRe = Math.log10(safeRe);
  const comp = Math.pow(1 + 0.144 * mach * mach, 0.65);
  return 0.455 / (Math.pow(logRe, 2.58) * comp);
}

function computeFormFactor(node: VspGeomNode, finenessOrTc: number): number {
  if (node.typeName === 'Wing') {
    // OpenVSP 3.57.1 Hoerner airfoil form factor
    const tc = Math.max(0.01, Math.min(0.35, finenessOrTc));
    return Math.min(2.6, 1 + 2 * tc + 60 * Math.pow(tc, 4));
  }
  // OpenVSP 3.57.1 Hoerner streamlined body form factor
  const fr = Math.max(1.0, finenessOrTc);
  return Math.min(3.5, 1 + 1.5 / Math.pow(fr, 1.5) + 7 / Math.pow(fr, 3));
}

function interferenceFactor(): number {
  return 1.0;
}

export function analyzeVsp3Model(
  model: ParsedVsp3Model,
  flightCondition: FlightCondition = FLIGHT_CONDITION_PRESETS[0]
): AnalyzedVsp3Result {
  const atmosphere = computeIsaAtmosphere(flightCondition.altitude_m, flightCondition.mach);
  const audits: ComponentGeometryAudit[] = [];
  const diagnostics: DiagnosticCheck[] = [];
  let wingSummary: WingPlanformSummary | null = null;
  let largestWingArea = 0;

  const sweepByGeomId = new Map<string, number>();

  for (const node of model.geoms) {
    const isSubmerged =
      node.role === 'cryo_tank' &&
      model.geoms.some((other) => (other.role === 'fuselage' || other.role === 'fairing') && isBoxContained(node, other, 0.25));

    let theoArea = 0;
    let theoVol = 0;
    let charLengthM = Math.max(0.2, node.bbox.xLen || 1);
    let finenessOrTc = 6;
    let finenessKind: 'FR' | 't/c' = 'FR';
    let xsecCount = 0;

    if ((node.typeName === 'Fuselage' || node.typeName === 'Stack') && node.fuselageStations && node.fuselageStations.length >= 2) {
      const m = integrateFuselage(node.fuselageStations);
      theoArea = m.surfaceArea;
      theoVol = m.volume;
      charLengthM = m.length;
      const dEq = Math.max(0.05, Math.sqrt((4 * m.maxArea) / Math.PI));
      finenessOrTc = m.length / dEq;
      xsecCount = node.fuselageStations.length;
    } else if (node.typeName === 'Pod') {
      const pLen = node.pod?.length ?? Math.max(0.2, node.bbox.xLen);
      const pFr = node.pod?.fineRatio ?? 4;
      const mult = node.symPlanarXZ ? 2 : 1;
      const m = integratePod(pLen, pFr, node.role === 'cryo_tank');
      theoArea = m.surfaceArea * mult;
      theoVol = m.volume * mult;
      charLengthM = m.length;
      finenessOrTc = pFr;
      xsecCount = 2;
    } else if (node.typeName === 'Wing') {
      const w = integrateWing(node);
      theoArea = w.surfaceArea;
      theoVol = w.volume;
      charLengthM = w.charLength;
      finenessOrTc = w.avgTc;
      finenessKind = 't/c';
      xsecCount = (node.wingSections?.length ?? 0) + 1;
      sweepByGeomId.set(node.id, w.sweepC4Deg);

      if (node.role === 'wing' && w.planformArea > largestWingArea) {
        largestWingArea = w.planformArea;
        wingSummary = {
          wingName: node.name,
          sRefM2: w.planformArea,
          spanM: w.totalSpan,
          aspectRatio: w.planformArea > 0 ? (w.totalSpan * w.totalSpan) / w.planformArea : 0,
          macM: w.mac,
          rootChordM: w.rootChord,
          tipChordM: w.tipChord,
          taperRatio: w.rootChord > 0 ? w.tipChord / w.rootChord : 1,
          sweepC4Deg: w.sweepC4Deg,
          avgDihedralDeg: w.avgDihedralDeg,
          avgThicknessRatio: w.avgTc,
          avgCamber: w.avgCamber,
          twistDeltaDeg: w.twistDeltaDeg,
          symmetric: node.symPlanarXZ,
        };
      }
    } else if (node.typeName === 'Ellipsoid' && node.ellipsoid) {
      const e = integrateEllipsoid(node.ellipsoid.aRadius, node.ellipsoid.bRadius, node.ellipsoid.cRadius);
      theoArea = e.surfaceArea;
      theoVol = e.volume;
      charLengthM = Math.max(0.1, node.ellipsoid.aRadius * 2);
      const dEq = Math.max(0.05, 2 * Math.sqrt(node.ellipsoid.bRadius * node.ellipsoid.cRadius));
      finenessOrTc = charLengthM / dEq;
      xsecCount = 1;
    } else if (node.typeName === 'Prop' && node.prop) {
      const r = node.prop.diameter * 0.5;
      theoArea = 0.08 * Math.PI * r * r * node.prop.numBlades;
      theoVol = theoArea * 0.03;
      charLengthM = Math.max(0.15, node.prop.diameter * 0.12);
      finenessOrTc = 0.12;
      finenessKind = 't/c';
      xsecCount = node.prop.numBlades;
    } else {
      const { xLen, yLen, zLen } = node.bbox;
      const lx = Math.max(0.1, xLen || 1);
      const ly = Math.max(0.1, yLen || 1);
      const lz = Math.max(0.1, zLen || 1);
      theoArea = 2 * (lx * ly + ly * lz + lx * lz) * 0.72;
      theoVol = lx * ly * lz * 0.55;
      charLengthM = lx;
      finenessOrTc = lx / Math.max(0.1, Math.sqrt(ly * lz));
    }

    const wetScale = isSubmerged ? 0.0 : node.role === 'fairing' ? 0.78 : node.typeName === 'Wing' ? 0.94 : 0.95;
    audits.push({
      id: node.id,
      name: node.name,
      typeName: node.typeName,
      rawTypeName: node.rawTypeName,
      role: node.role,
      symPlanarXZ: node.symPlanarXZ,
      isSubmerged,
      theo_area_m2: theoArea,
      wet_area_m2: theoArea * wetScale,
      theo_vol_m3: theoVol,
      wet_vol_m3: isSubmerged ? 0 : theoVol * (node.role === 'fairing' ? 0.85 : 0.98),
      charLengthM,
      finenessOrTc,
      finenessKind,
      xsecCount,
      parentId: node.parentId,
    });
  }

  const sRefM2 = wingSummary?.sRefM2 && wingSummary.sRefM2 > 0
    ? wingSummary.sRefM2
    : Math.max(1, model.bbox.xLen * model.bbox.yLen * 0.55 || audits.reduce((acc, a) => acc + a.wet_area_m2, 0) * 0.25);

  const compGeomComponents: CompGeomEntry[] = audits.map((a) => ({
    name: a.name,
    theo_area_m2: a.theo_area_m2,
    wet_area_m2: a.wet_area_m2,
    theo_vol_m3: a.theo_vol_m3,
    wet_vol_m3: a.wet_vol_m3,
  }));

  const compGeomTotals: CompGeomEntry = {
    name: 'Totals',
    theo_area_m2: compGeomComponents.reduce((s, c) => s + c.theo_area_m2, 0),
    wet_area_m2: compGeomComponents.reduce((s, c) => s + c.wet_area_m2, 0),
    theo_vol_m3: compGeomComponents.reduce((s, c) => s + c.theo_vol_m3, 0),
    wet_vol_m3: compGeomComponents.reduce((s, c) => s + c.wet_vol_m3, 0),
  };

  // Parasite drag buildup
  const rawParasite = model.geoms.map((node, idx) => {
    const audit = audits[idx];
    const re = (atmosphere.densityKgM3 * atmosphere.vinfMS * audit.charLengthM) / atmosphere.viscosityPaS;
    const cf = audit.wet_area_m2 > 0 ? computeCfTurbulent(re, flightCondition.mach) : 0;
    const ff = computeFormFactor(node, audit.finenessOrTc);
    const q = interferenceFactor();
    const f_m2 = audit.wet_area_m2 * ff * q * cf;
    const cd0 = f_m2 / sRefM2;
    return {
      name: node.name,
      s_wet_m2: audit.wet_area_m2,
      ff,
      re,
      cf,
      q,
      f_m2,
      cd0,
      pct_total: 0,
    };
  });

  const totalF = rawParasite.reduce((s, c) => s + c.f_m2, 0);
  const totalCd0 = rawParasite.reduce((s, c) => s + c.cd0, 0);
  const parasiteComponents: ParasiteComponent[] = rawParasite.map((c) => ({
    ...c,
    pct_total: totalF > 0 ? (c.f_m2 / totalF) * 100 : 0,
  }));

  // Polar sweep (only when model includes a lifting wing surface)
  const polar: PolarPoint[] = [];
  let peakLod: { aoa_deg: number; lod: number } | null = null;

  if (wingSummary && wingSummary.aspectRatio > 0.5) {
    const ar = wingSummary.aspectRatio;
    const mEff = Math.min(0.88, Math.max(0.05, flightCondition.mach));
    const beta = Math.sqrt(Math.max(0.18, 1 - mEff * mEff));
    const sweepRad = wingSummary.sweepC4Deg * DEG2RAD;
    const tanSweep = Math.tan(sweepRad);
    const eta = 0.95;

    // Polhamus compressible 3D lift-curve slope (per rad -> per deg)
    const clAlphaRad = (2 * Math.PI * ar) / (2 + Math.sqrt(4 + ((ar * beta) / eta) ** 2 * (1 + (tanSweep * tanSweep) / (beta * beta))));
    const clAlphaDeg = clAlphaRad * DEG2RAD;

    // Zero-lift AoA proxy from camber + average twist
    const alphaZeroDeg = -(wingSummary.avgCamber * 100) * 0.95 - wingSummary.twistDeltaDeg * 0.25;

    // Raymer sweep-aware Oswald efficiency
    const cosLe = Math.max(0.5, Math.cos(sweepRad));
    const eRaw =
      Math.abs(wingSummary.sweepC4Deg) > 15
        ? 4.61 * (1 - 0.045 * Math.pow(ar, 0.68)) * Math.pow(cosLe, 0.15) - 3.1
        : 1.78 * (1 - 0.045 * Math.pow(ar, 0.68)) - 0.64;
    const oswaldE = Math.min(0.91, Math.max(0.58, eRaw));

    const aoas = [-2, -1, 0, 1, 2, 3, 4, 5, 6, 8, 10];
    for (const aoa of aoas) {
      const clLinear = clAlphaDeg * (aoa - alphaZeroDeg);
      // Soft high-AoA stall roll-off past ~9 deg
      const cl = aoa > 8 ? clLinear * (1 - 0.03 * (aoa - 8)) : clLinear;
      const cdi = (cl * cl) / (Math.PI * oswaldE * ar);
      const cdTot = totalCd0 + cdi;
      const lod = cdTot > 1e-6 ? cl / cdTot : 0;
      const cmY = -0.04 - 0.09 * cl;

      if (!peakLod || lod > peakLod.lod) {
        peakLod = { aoa_deg: aoa, lod };
      }

      polar.push({
        aoa_deg: aoa,
        mach: flightCondition.mach,
        cl_tot: cl,
        cd_o: totalCd0,
        cd_i: cdi,
        cd_tot: cdTot,
        l_over_d: lod,
        cl_w: cl,
        cd_w: cdTot,
        lod_w: lod,
        e: oswaldE,
        cm_y: cmY,
      });
    }
  }

  // Generic sanity diagnostics
  diagnostics.push({
    id: 'geom-count',
    severity: model.geoms.length > 0 ? 'ok' : 'warn',
    title: 'Component Integrity',
    detail:
      model.geoms.length > 0
        ? `Parsed ${model.geoms.length} geometry node(s) across ${new Set(model.geoms.map((g) => g.typeName)).size} OpenVSP type(s).`
        : 'No <Geom> elements were found in this .vsp3 file.',
  });

  const unsupported = model.geoms.filter((g) => g.typeName === 'Unknown');
  if (unsupported.length > 0) {
    diagnostics.push({
      id: 'unsupported-types',
      severity: 'warn',
      title: 'Approximated Geometry Types',
      detail: `${unsupported.length} component(s) (${Array.from(new Set(unsupported.map((u) => u.rawTypeName))).join(', ')}) use bounding-box estimates.`,
    });
  }

  if (wingSummary) {
    diagnostics.push({
      id: 'wing-sym',
      severity: wingSummary.symmetric ? 'ok' : 'warn',
      title: 'Wing Symmetry',
      detail: wingSummary.symmetric
        ? `Main wing "${wingSummary.wingName}" is XZ-mirrored (span ${wingSummary.spanM.toFixed(2)} m, AR ${wingSummary.aspectRatio.toFixed(2)}).`
        : `Main wing "${wingSummary.wingName}" is single-sided (no XZ symmetry flag). Verify intended span.`,
    });

    const adgOk = wingSummary.spanM <= 52.12 && model.bbox.zLen <= 18.29;
    diagnostics.push({
      id: 'adg-iv',
      severity: adgOk ? 'ok' : 'warn',
      title: 'FAA ADG IV Reference Envelope',
      detail: adgOk
        ? `Span ${wingSummary.spanM.toFixed(2)} m (≤ 52.12 m) and height ${model.bbox.zLen.toFixed(2)} m (≤ 18.29 m) fit Group IV gates.`
        : `Exceeds optional Group IV gate limit (52.12 m span / 18.29 m height). Current: ${wingSummary.spanM.toFixed(2)} m × ${model.bbox.zLen.toFixed(2)} m.`,
    });
  } else {
    diagnostics.push({
      id: 'no-wing',
      severity: 'warn',
      title: 'No Lifting Wing Detected',
      detail: 'Geometry & parasite drag were computed cleanly; lifting-surface polar sweep requires at least one Wing component.',
    });
  }

  const submergedCount = audits.filter((a) => a.isSubmerged).length;
  if (submergedCount > 0) {
    diagnostics.push({
      id: 'internal-parts',
      severity: 'ok',
      title: 'Internal Volume Accounting',
      detail: `${submergedCount} internal vessel(s) detected inside outer hulls; excluded from wetted area and parasite drag.`,
    });
  }

  const variant: ModelVariantData = {
    prefix: model.fileName.replace(/\.vsp3$/i, ''),
    comp_geom: {
      totals: compGeomTotals,
      components: compGeomComponents,
    },
    parasite_drag: {
      conditions: {
        mach: flightCondition.mach,
        altitude_m: flightCondition.altitude_m,
        vinf_m_s: atmosphere.vinfMS,
        s_ref_m2: sRefM2,
      },
      totals: {
        f_m2: totalF,
        cd0_form: totalCd0,
      },
      components: parasiteComponents,
    },
    polar_m080: polar,
  };

  return {
    variant,
    atmosphere,
    flightCondition,
    componentAudits: audits,
    wingSummary,
    hasWing: Boolean(wingSummary),
    hasCryoTank: model.geoms.some((g) => g.role === 'cryo_tank'),
    peakLod,
    diagnostics,
    sourceKind: 'estimated',
    notes: [
      'Surface areas, volumes, Schlichting turbulent skin friction, and Polhamus lifting-surface polars are computed locally from the parsed .vsp3 geometry.',
      'For exact OpenVSP panel/VLM solver values, optionally attach matching _CompGeom.csv, _ParasiteBuildUp.csv, or .polar files via Upload.',
    ],
  };
}

/**
 * Optional CSV / .polar sidecar parsers for power users who run OpenVSP locally
 * and want to overlay exact solver outputs onto any uploaded .vsp3 model.
 */
function parseCsvLines(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
    .map((l) => l.split(',').map((c) => c.trim()));
}

export function tryParseCompGeomCsv(text: string): { totals: CompGeomEntry; components: CompGeomEntry[] } | null {
  const rows = parseCsvLines(text);
  const headerIdx = rows.findIndex((r) => r[0]?.toLowerCase() === 'name' && r.some((c) => c.toLowerCase().includes('wet_area')));
  if (headerIdx < 0) return null;
  const header = rows[headerIdx].map((h) => h.toLowerCase());
  const iTheoA = header.findIndex((h) => h.includes('theo_area'));
  const iWetA = header.findIndex((h) => h.includes('wet_area'));
  const iTheoV = header.findIndex((h) => h.includes('theo_vol'));
  const iWetV = header.findIndex((h) => h.includes('wet_vol'));
  if (iWetA < 0) return null;

  const components: CompGeomEntry[] = [];
  let totals: CompGeomEntry | null = null;
  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const r = rows[i];
    const name = r[0];
    if (!name || name.toLowerCase().startsWith('tag_name')) break;
    const entry: CompGeomEntry = {
      name,
      theo_area_m2: Number(r[iTheoA]) || 0,
      wet_area_m2: Number(r[iWetA]) || 0,
      theo_vol_m3: Number(r[iTheoV]) || 0,
      wet_vol_m3: Number(r[iWetV]) || 0,
    };
    if (name.toLowerCase() === 'totals') {
      totals = entry;
      break;
    }
    components.push(entry);
  }
  if (components.length === 0) return null;
  return {
    totals: totals ?? {
      name: 'Totals',
      theo_area_m2: components.reduce((s, c) => s + c.theo_area_m2, 0),
      wet_area_m2: components.reduce((s, c) => s + c.wet_area_m2, 0),
      theo_vol_m3: components.reduce((s, c) => s + c.theo_vol_m3, 0),
      wet_vol_m3: components.reduce((s, c) => s + c.wet_vol_m3, 0),
    },
    components,
  };
}

export function tryParseParasiteCsv(text: string): {
  totals: { f_m2: number; cd0_form: number };
  components: ParasiteComponent[];
} | null {
  const rows = parseCsvLines(text);
  const headerIdx = rows.findIndex((r) => r.some((c) => c.toLowerCase() === 'ff') && r.some((c) => c.toLowerCase().includes('cd')));
  if (headerIdx < 0) return null;
  const header = rows[headerIdx].map((h) => h.toLowerCase());
  const iSwet = header.findIndex((h) => h.includes('swet') || h.includes('s_wet'));
  const iFf = header.findIndex((h) => h === 'ff');
  const iRe = header.findIndex((h) => h === 're' || h.includes('reynolds'));
  const iCf = header.findIndex((h) => h === 'cf');
  const iQ = header.findIndex((h) => h === 'q');
  const iF = header.findIndex((h) => h === 'f' || h.startsWith('f_'));
  const iCd = header.findIndex((h) => h.includes('cd'));
  const iPct = header.findIndex((h) => h.includes('perc') || h.includes('%') || h.includes('pct'));

  const components: ParasiteComponent[] = [];
  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const r = rows[i];
    const name = r[0];
    if (!name) continue;
    const lowerName = name.toLowerCase();
    if (lowerName.startsWith('excrescence') || lowerName.startsWith('total') || lowerName.includes('sub-total')) {
      break;
    }
    components.push({
      name,
      s_wet_m2: Number(r[iSwet]) || 0,
      ff: Number(r[iFf]) || 1,
      re: Number(r[iRe]) || 0,
      cf: Number(r[iCf]) || 0,
      q: Number(r[iQ]) || 1,
      f_m2: Number(r[iF]) || 0,
      cd0: Number(r[iCd]) || 0,
      pct_total: Number(r[iPct]) || 0,
    });
  }
  if (components.length === 0) return null;
  const totalF = components.reduce((s, c) => s + c.f_m2, 0);
  const totalCd0 = components.reduce((s, c) => s + c.cd0, 0);
  return {
    totals: { f_m2: totalF, cd0_form: totalCd0 },
    components: components.map((c) => ({
      ...c,
      pct_total: c.pct_total > 0 ? c.pct_total : totalF > 0 ? (c.f_m2 / totalF) * 100 : 0,
    })),
  };
}

export function tryParsePolarFile(text: string): PolarPoint[] | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return null;
  const headerIdx = lines.findIndex((l) => l.toLowerCase().includes('aoa') && l.toLowerCase().includes('cl'));
  if (headerIdx < 0) return null;
  const cols = lines[headerIdx].split(/\s+|,/).map((c) => c.trim().toLowerCase()).filter(Boolean);
  const idx = (names: string[]) => cols.findIndex((c) => names.includes(c));
  const iAoa = idx(['aoa', 'alpha', 'aoa_deg']);
  const iMach = idx(['mach']);
  const iCl = idx(['cl', 'cltot', 'cl_tot']);
  const iCdo = idx(['cdo', 'cd0', 'cd_o']);
  const iCdi = idx(['cdi', 'cd_i']);
  const iCdTot = idx(['cdtot', 'cd_tot', 'cd']);
  const iLod = idx(['l/d', 'lod', 'l_over_d']);
  const iE = idx(['e']);
  const iCmy = idx(['cmy', 'cm_y', 'cm']);
  if (iAoa < 0 || iCl < 0) return null;

  const points: PolarPoint[] = [];
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const parts = lines[i].split(/\s+|,/).filter(Boolean);
    if (parts.length < cols.length - 2) continue;
    const aoa = Number(parts[iAoa]);
    const cl = Number(parts[iCl]);
    if (!Number.isFinite(aoa) || !Number.isFinite(cl)) continue;
    const cdo = iCdo >= 0 ? Number(parts[iCdo]) || 0 : 0;
    const cdi = iCdi >= 0 ? Number(parts[iCdi]) || 0 : 0;
    const cdTot = iCdTot >= 0 ? Number(parts[iCdTot]) || cdo + cdi : cdo + cdi;
    const lod = iLod >= 0 ? Number(parts[iLod]) || (cdTot > 0 ? cl / cdTot : 0) : cdTot > 0 ? cl / cdTot : 0;
    points.push({
      aoa_deg: aoa,
      mach: iMach >= 0 ? Number(parts[iMach]) || 0.8 : 0.8,
      cl_tot: cl,
      cd_o: cdo,
      cd_i: cdi,
      cd_tot: cdTot,
      l_over_d: lod,
      cl_w: cl,
      cd_w: cdTot,
      lod_w: lod,
      e: iE >= 0 ? Number(parts[iE]) || 0.8 : 0.8,
      cm_y: iCmy >= 0 ? Number(parts[iCmy]) || 0 : 0,
    });
  }
  return points.length > 0 ? points : null;
}
