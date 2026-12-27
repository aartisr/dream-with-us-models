/**
 * Client-side OpenVSP (.vsp3) XML parser using native DOMParser.
 * Extracts hierarchical Geom nodes, Fuselage XSecs, WingSections, and Pod parameters.
 */

import type {
  AeroPartRole,
  AirfoilCurve,
  FuselageCurveType,
  FuselageStation,
  ParsedVsp3Model,
  PodSpec,
  VspBBox,
  VspGeomNode,
  VspGeomType,
  VspXForm,
  WingSectionSpec,
} from '../types/vsp3';

function directChild(el: Element | null, tagName: string): Element | null {
  if (!el) return null;
  for (let i = 0; i < el.children.length; i += 1) {
    if (el.children[i].tagName === tagName) {
      return el.children[i];
    }
  }
  return null;
}

function directChildren(el: Element | null, tagName: string): Element[] {
  if (!el) return [];
  const out: Element[] = [];
  for (let i = 0; i < el.children.length; i += 1) {
    if (el.children[i].tagName === tagName) {
      out.push(el.children[i]);
    }
  }
  return out;
}

function readText(el: Element | null, tagName: string, fallback = ''): string {
  const child = directChild(el, tagName);
  return child?.textContent?.trim() || fallback;
}

function readParmVal(container: Element | null, tagName: string, fallback = 0): number {
  const node = directChild(container, tagName);
  if (!node) return fallback;
  const raw = node.getAttribute('Value');
  if (raw === null) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBBox(parmContainer: Element | null): VspBBox {
  const bboxEl = directChild(parmContainer, 'BBox');
  return {
    xMin: readParmVal(bboxEl, 'X_Min', 0),
    xLen: readParmVal(bboxEl, 'X_Len', 0),
    yMin: readParmVal(bboxEl, 'Y_Min', 0),
    yLen: readParmVal(bboxEl, 'Y_Len', 0),
    zMin: readParmVal(bboxEl, 'Z_Min', 0),
    zLen: readParmVal(bboxEl, 'Z_Len', 0),
  };
}

function parseXForm(parmContainer: Element | null): VspXForm {
  const xf = directChild(parmContainer, 'XForm');
  return {
    x: readParmVal(xf, 'X_Location', readParmVal(xf, 'X_Rel_Location', 0)),
    y: readParmVal(xf, 'Y_Location', readParmVal(xf, 'Y_Rel_Location', 0)),
    z: readParmVal(xf, 'Z_Location', readParmVal(xf, 'Z_Rel_Location', 0)),
    rxDeg: readParmVal(xf, 'X_Rotation', readParmVal(xf, 'X_Rel_Rotation', 0)),
    ryDeg: readParmVal(xf, 'Y_Rotation', readParmVal(xf, 'Y_Rel_Rotation', 0)),
    rzDeg: readParmVal(xf, 'Z_Rotation', readParmVal(xf, 'Z_Rel_Rotation', 0)),
    scale: readParmVal(xf, 'Scale', 1) || 1,
  };
}

export function classifyAeroRole(name: string, typeName: VspGeomType): AeroPartRole {
  const lower = name.toLowerCase();
  if (lower.includes('fairing') || lower.includes('spine')) return 'fairing';
  if (typeName === 'Wing') {
    if (lower.includes('vertical') || lower.includes('vstab') || lower.includes('fin')) return 'vstab';
    if (lower.includes('horizontal') || lower.includes('hstab') || lower.includes('tailplane')) return 'hstab';
    return 'wing';
  }
  if (typeName === 'Fuselage') {
    return 'fuselage';
  }
  if (lower.includes('nacelle') || lower.includes('engine') || lower.includes('cf6')) return 'nacelle';
  if (lower.includes('vessel') || lower.includes('cryo') || lower.includes('tank') || lower.includes('lng')) {
    return 'cryo_tank';
  }
  if (lower.includes('fuselage')) return 'fuselage';
  return 'other';
}

function normalizeGeomType(raw: string): VspGeomType {
  if (raw === 'Fuselage' || raw === 'Wing' || raw === 'Pod') return raw;
  return 'Unknown';
}

function parseCurveType(rawName: string): FuselageCurveType {
  if (rawName === 'Point') return 'Point';
  if (rawName === 'SuperEllipse') return 'SuperEllipse';
  if (rawName === 'Circle') return 'Circle';
  if (rawName === 'RoundedRectangle') return 'RoundedRectangle';
  return 'Ellipse';
}

function parseFuselageStations(geomEl: Element, fallbackLen: number): FuselageStation[] {
  const fg = directChild(geomEl, 'FuselageGeom');
  const surf = directChild(fg, 'XSecSurf');
  const xsecs = directChildren(surf, 'XSec');

  return xsecs.map((xs) => {
    const xsecParms = directChild(directChild(xs, 'ParmContainer'), 'XSec');
    const curvePc = directChild(directChild(directChild(xs, 'XSec'), 'XSecCurve'), 'ParmContainer');
    const curveName = readText(curvePc, 'Name', 'Ellipse');
    const curveType = parseCurveType(curveName);
    const xcParms = directChild(curvePc, 'XSecCurve');

    let width = 0;
    let height = 0;
    let superM = 2;
    let superN = 2;
    let superMBot = 2;
    let superNBot = 2;

    if (curveType === 'Point') {
      width = 0.03;
      height = 0.03;
    } else if (curveType === 'SuperEllipse') {
      width = readParmVal(xcParms, 'Super_Width', 1);
      height = readParmVal(xcParms, 'Super_Height', 1);
      superM = readParmVal(xcParms, 'Super_M', 2);
      superN = readParmVal(xcParms, 'Super_N', 2);
      superMBot = readParmVal(xcParms, 'Super_M_bot', superM);
      superNBot = readParmVal(xcParms, 'Super_N_bot', superN);
    } else if (curveType === 'Circle') {
      const d = readParmVal(xcParms, 'Circle_Diameter', readParmVal(xcParms, 'Diameter', 1));
      width = d;
      height = d;
    } else if (curveType === 'RoundedRectangle') {
      width = readParmVal(xcParms, 'RoundedRect_Width', 1);
      height = readParmVal(xcParms, 'RoundedRect_Height', 1);
      superM = 4;
      superN = 4;
      superMBot = 4;
      superNBot = 4;
    } else {
      width = readParmVal(xcParms, 'Ellipse_Width', 1);
      height = readParmVal(xcParms, 'Ellipse_Height', 1);
    }

    return {
      xLocPct: readParmVal(xsecParms, 'XLocPercent', 0),
      yLocPct: readParmVal(xsecParms, 'YLocPercent', 0),
      zLocPct: readParmVal(xsecParms, 'ZLocPercent', 0),
      refLength: readParmVal(xsecParms, 'RefLength', fallbackLen) || fallbackLen,
      curveType,
      width,
      height,
      superM,
      superN,
      superMBot,
      superNBot,
    };
  });
}

function parseAirfoilCurve(xsEl: Element): AirfoilCurve {
  const curvePc = directChild(directChild(directChild(xsEl, 'XSec'), 'XSecCurve'), 'ParmContainer');
  const typeName = readText(curvePc, 'Name', 'FourSeries');
  const xc = directChild(curvePc, 'XSecCurve');
  return {
    typeName,
    chord: readParmVal(xc, 'Chord', 1),
    camber: readParmVal(xc, 'Camber', 0),
    camberLoc: readParmVal(xc, 'CamberLoc', 0.2) || 0.2,
    thickChord: readParmVal(xc, 'ThickChord', 0.12) || 0.12,
    invert: readParmVal(xc, 'Invert', 0) > 0.5,
    sharpTE: readParmVal(xc, 'SharpTEFlag', 1) > 0.5,
  };
}

function parseWingData(geomEl: Element): {
  wingRootCurve?: AirfoilCurve;
  wingSections: WingSectionSpec[];
} {
  const wg = directChild(geomEl, 'WingGeom');
  const surf = directChild(wg, 'XSecSurf');
  const xsecs = directChildren(surf, 'XSec');
  if (xsecs.length === 0) {
    return { wingSections: [] };
  }

  const rootCurve = parseAirfoilCurve(xsecs[0]);
  const sections: WingSectionSpec[] = [];

  for (let i = 1; i < xsecs.length; i += 1) {
    const xs = xsecs[i];
    const xp = directChild(directChild(xs, 'ParmContainer'), 'XSec');
    const curve = parseAirfoilCurve(xs);
    sections.push({
      span: readParmVal(xp, 'Span', 1),
      projectedSpan: readParmVal(xp, 'ProjectedSpan', 1),
      rootChord: readParmVal(xp, 'Root_Chord', curve.chord),
      tipChord: readParmVal(xp, 'Tip_Chord', curve.chord),
      sweepDeg: readParmVal(xp, 'Sweep', 0),
      sweepLocation: readParmVal(xp, 'Sweep_Location', 0),
      dihedralDeg: readParmVal(xp, 'Dihedral', 0),
      twistDeg: readParmVal(xp, 'Twist', 0),
      twistLocation: readParmVal(xp, 'Twist_Location', 0.25),
      sectTessU: Math.max(2, Math.round(readParmVal(xp, 'SectTess_U', 6))),
      curve,
    });
  }

  return { wingRootCurve: rootCurve, wingSections: sections };
}

function parsePodData(pc: Element | null, bbox: VspBBox): PodSpec {
  const design = directChild(pc, 'Design');
  const length = readParmVal(design, 'Length', bbox.xLen || 4);
  const fineRatio = readParmVal(design, 'FineRatio', 4) || 4;
  return { length, fineRatio };
}

export function parseVsp3Xml(xmlText: string, fileName = 'model.vsp3'): ParsedVsp3Model {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error(`Invalid OpenVSP XML in ${fileName}: ${parseError.textContent?.slice(0, 140) ?? 'parse error'}`);
  }

  const root = doc.documentElement;
  if (!root || root.tagName !== 'Vsp_Geometry') {
    throw new Error(`${fileName} is not an OpenVSP Vsp_Geometry document.`);
  }

  const vspVersion = readText(root, 'Version', '5');
  const vehicleEl = directChild(root, 'Vehicle');
  if (!vehicleEl) {
    throw new Error(`${fileName} does not contain a <Vehicle> element.`);
  }

  const vehiclePc = directChild(vehicleEl, 'ParmContainer');
  const vehicleName = readText(vehiclePc, 'Name', fileName);
  const vehicleBBox = parseBBox(vehiclePc);

  const geomEls = directChildren(vehicleEl, 'Geom');
  const geoms: VspGeomNode[] = geomEls.map((geomEl) => {
    const pc = directChild(geomEl, 'ParmContainer');
    const gb = directChild(geomEl, 'GeomBase');
    const id = readText(pc, 'ID', crypto.randomUUID?.() ?? Math.random().toString(36).slice(2));
    const name = readText(pc, 'Name', 'Unnamed_Geom');
    const typeName = normalizeGeomType(readText(gb, 'TypeName', 'Unknown'));
    const parentId = readText(gb, 'ParentID', 'NONE');
    const bbox = parseBBox(pc);
    const xform = parseXForm(pc);
    const symEl = directChild(pc, 'Sym');
    const symPlanarXZ = (Math.round(readParmVal(symEl, 'Sym_Planar_Flag', 0)) & 2) !== 0;
    const shapeEl = directChild(pc, 'Shape');
    const tessU = Math.max(8, Math.round(readParmVal(shapeEl, 'Tess_U', 24)));
    const tessW = Math.max(12, Math.round(readParmVal(shapeEl, 'Tess_W', 24)));
    const role = classifyAeroRole(name, typeName);

    const node: VspGeomNode = {
      id,
      name,
      typeName,
      role,
      parentId,
      xform,
      symPlanarXZ,
      bbox,
      tessU,
      tessW,
    };

    if (typeName === 'Fuselage') {
      node.fuselageStations = parseFuselageStations(geomEl, bbox.xLen || 10);
    } else if (typeName === 'Wing') {
      const wingData = parseWingData(geomEl);
      node.wingRootCurve = wingData.wingRootCurve;
      node.wingSections = wingData.wingSections;
    } else if (typeName === 'Pod') {
      node.pod = parsePodData(pc, bbox);
    }

    return node;
  });

  // Compute tight overall BBox fallback if XML BBox was empty
  let computedBBox = vehicleBBox;
  if (computedBBox.xLen <= 0 && geoms.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const g of geoms) {
      minX = Math.min(minX, g.bbox.xMin);
      maxX = Math.max(maxX, g.bbox.xMin + g.bbox.xLen);
      minY = Math.min(minY, g.bbox.yMin);
      maxY = Math.max(maxY, g.bbox.yMin + g.bbox.yLen);
      minZ = Math.min(minZ, g.bbox.zMin);
      maxZ = Math.max(maxZ, g.bbox.zMin + g.bbox.zLen);
    }
    if (Number.isFinite(minX)) {
      computedBBox = {
        xMin: minX,
        xLen: maxX - minX,
        yMin: minY,
        yLen: maxY - minY,
        zMin: minZ,
        zLen: maxZ - minZ,
      };
    }
  }

  return {
    fileName,
    vehicleName,
    vspVersion,
    bbox: computedBBox,
    geoms,
  };
}
