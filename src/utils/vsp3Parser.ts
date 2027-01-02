/**
 * Client-side OpenVSP (.vsp3) XML parser using native DOMParser.
 * Extracts hierarchical Geom nodes, Fuselage/Stack XSecs, WingSections, Pods, Ellipsoids, and Props.
 */

import type {
  AeroPartRole,
  AirfoilCurve,
  EllipsoidSpec,
  FuselageCurveType,
  FuselageStation,
  ParsedVsp3Model,
  PodSpec,
  PropSpec,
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

function parseXForm(parmContainer: Element | null): { xform: VspXForm; isAbs: boolean } {
  const xf = directChild(parmContainer, 'XForm');
  const absX = directChild(xf, 'X_Location');
  const absY = directChild(xf, 'Y_Location');
  const absZ = directChild(xf, 'Z_Location');
  const isAbs = Boolean(absX || absY || absZ);
  return {
    isAbs,
    xform: {
      x: readParmVal(xf, 'X_Location', readParmVal(xf, 'X_Rel_Location', 0)),
      y: readParmVal(xf, 'Y_Location', readParmVal(xf, 'Y_Rel_Location', 0)),
      z: readParmVal(xf, 'Z_Location', readParmVal(xf, 'Z_Rel_Location', 0)),
      rxDeg: readParmVal(xf, 'X_Rotation', readParmVal(xf, 'X_Rel_Rotation', 0)),
      ryDeg: readParmVal(xf, 'Y_Rotation', readParmVal(xf, 'Y_Rel_Rotation', 0)),
      rzDeg: readParmVal(xf, 'Z_Rotation', readParmVal(xf, 'Z_Rel_Rotation', 0)),
      scale: readParmVal(xf, 'Scale', 1) || 1,
    },
  };
}

export function classifyAeroRole(name: string, typeName: VspGeomType): AeroPartRole {
  const lower = name.toLowerCase();
  if (lower.includes('fairing') || lower.includes('spine') || lower.includes('cowl')) return 'fairing';
  if (typeName === 'Wing') {
    if (lower.includes('vertical') || lower.includes('vstab') || lower.includes('fin') || lower.includes('rudder')) {
      return 'vstab';
    }
    if (lower.includes('horizontal') || lower.includes('hstab') || lower.includes('tailplane') || lower.includes('elev')) {
      return 'hstab';
    }
    return 'wing';
  }
  if (typeName === 'Fuselage' || typeName === 'Stack') {
    if (lower.includes('nacelle') || lower.includes('engine') || lower.includes('duct')) return 'nacelle';
    return 'fuselage';
  }
  if (lower.includes('nacelle') || lower.includes('engine') || lower.includes('cf6') || lower.includes('prop')) {
    return 'nacelle';
  }
  if (lower.includes('vessel') || lower.includes('cryo') || lower.includes('tank') || lower.includes('lng') || lower.includes('lh2')) {
    return 'cryo_tank';
  }
  if (lower.includes('fuselage') || lower.includes('body') || lower.includes('hull')) return 'fuselage';
  return 'other';
}

function normalizeGeomType(raw: string): VspGeomType {
  if (raw === 'Fuselage') return 'Fuselage';
  if (raw === 'Wing') return 'Wing';
  if (raw === 'Pod') return 'Pod';
  if (raw === 'Ellipsoid') return 'Ellipsoid';
  if (raw === 'Stack') return 'Stack';
  if (raw === 'Prop' || raw === 'Propeller') return 'Prop';
  return 'Unknown';
}

function parseCurveType(rawName: string): FuselageCurveType {
  if (rawName === 'Point') return 'Point';
  if (rawName === 'SuperEllipse') return 'SuperEllipse';
  if (rawName === 'Circle') return 'Circle';
  if (rawName === 'RoundedRectangle') return 'RoundedRectangle';
  return 'Ellipse';
}

function parseFuselageStations(geomEl: Element, fallbackLen: number, containerTag: 'FuselageGeom' | 'StackGeom' = 'FuselageGeom'): FuselageStation[] {
  const fg = directChild(geomEl, containerTag);
  const surf = directChild(fg, 'XSecSurf');
  const xsecs = directChildren(surf, 'XSec');
  let cumulativeX = 0;

  return xsecs.map((xs, idx) => {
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

    const refLen = readParmVal(xsecParms, 'RefLength', fallbackLen) || fallbackLen || 1;
    let xLocPct = readParmVal(xsecParms, 'XLocPercent', Number.NaN);
    let yLocPct = readParmVal(xsecParms, 'YLocPercent', 0);
    let zLocPct = readParmVal(xsecParms, 'ZLocPercent', 0);

    if (!Number.isFinite(xLocPct)) {
      if (containerTag === 'StackGeom') {
        const dx = idx === 0 ? 0 : readParmVal(xsecParms, 'XDelta', fallbackLen / Math.max(1, xsecs.length - 1));
        cumulativeX += dx;
        xLocPct = fallbackLen > 0 ? cumulativeX / fallbackLen : idx / Math.max(1, xsecs.length - 1);
        yLocPct = fallbackLen > 0 ? readParmVal(xsecParms, 'YDelta', 0) / fallbackLen : 0;
        zLocPct = fallbackLen > 0 ? readParmVal(xsecParms, 'ZDelta', 0) / fallbackLen : 0;
      } else {
        xLocPct = xsecs.length > 1 ? idx / (xsecs.length - 1) : 0;
      }
    }

    return {
      xLocPct,
      yLocPct,
      zLocPct,
      refLength: containerTag === 'StackGeom' ? fallbackLen : refLen,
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

function parseEllipsoidData(pc: Element | null, bbox: VspBBox): EllipsoidSpec {
  const design = directChild(pc, 'Design');
  return {
    aRadius: readParmVal(design, 'A_Radius', Math.max(0.25, bbox.xLen * 0.5)),
    bRadius: readParmVal(design, 'B_Radius', Math.max(0.25, bbox.yLen * 0.5)),
    cRadius: readParmVal(design, 'C_Radius', Math.max(0.25, bbox.zLen * 0.5)),
  };
}

function parsePropData(pc: Element | null, bbox: VspBBox): PropSpec {
  const design = directChild(pc, 'Design');
  return {
    diameter: readParmVal(design, 'Diameter', Math.max(0.5, bbox.yLen || bbox.zLen || 2)),
    numBlades: Math.max(2, Math.round(readParmVal(design, 'NumBlade', 3))),
  };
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
  const vehicleName = readText(vehiclePc, 'Name', fileName.replace(/\.vsp3$/i, ''));
  const vehicleBBox = parseBBox(vehiclePc);

  const geomEls = directChildren(vehicleEl, 'Geom');
  const relFlags = new Map<string, boolean>();

  const geoms: VspGeomNode[] = geomEls.map((geomEl) => {
    const pc = directChild(geomEl, 'ParmContainer');
    const gb = directChild(geomEl, 'GeomBase');
    const id = readText(pc, 'ID', globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2));
    const name = readText(pc, 'Name', 'Unnamed_Geom');
    const rawTypeName = readText(gb, 'TypeName', 'Unknown');
    const typeName = normalizeGeomType(rawTypeName);
    const parentId = readText(gb, 'ParentID', 'NONE');
    const bbox = parseBBox(pc);
    const { xform, isAbs } = parseXForm(pc);
    relFlags.set(id, isAbs);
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
      rawTypeName,
      role,
      parentId,
      xform,
      symPlanarXZ,
      bbox,
      tessU,
      tessW,
    };

    if (typeName === 'Fuselage') {
      node.fuselageStations = parseFuselageStations(geomEl, bbox.xLen || 10, 'FuselageGeom');
    } else if (typeName === 'Stack') {
      node.fuselageStations = parseFuselageStations(geomEl, bbox.xLen || 4, 'StackGeom');
    } else if (typeName === 'Wing') {
      const wingData = parseWingData(geomEl);
      node.wingRootCurve = wingData.wingRootCurve;
      node.wingSections = wingData.wingSections;
    } else if (typeName === 'Pod') {
      node.pod = parsePodData(pc, bbox);
    } else if (typeName === 'Ellipsoid') {
      node.ellipsoid = parseEllipsoidData(pc, bbox);
    } else if (typeName === 'Prop') {
      node.prop = parsePropData(pc, bbox);
    }

    return node;
  });

  // Resolve relative transforms when XML omitted absolute X_Location / Y_Location / Z_Location
  const byId = new Map<string, VspGeomNode>(geoms.map((g) => [g.id, g]));
  for (const g of geoms) {
    if (!relFlags.get(g.id) && g.parentId && g.parentId !== 'NONE') {
      const parent = byId.get(g.parentId);
      if (parent) {
        g.xform.x += parent.xform.x;
        g.xform.y += parent.xform.y;
        g.xform.z += parent.xform.z;
      }
    }
  }

  let computedBBox = vehicleBBox;
  if (computedBBox.xLen <= 0 && geoms.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const g of geoms) {
      const hasBox = g.bbox.xLen > 0 || g.bbox.yLen > 0 || g.bbox.zLen > 0;
      const gx0 = hasBox ? g.bbox.xMin : g.xform.x;
      const gx1 = hasBox ? g.bbox.xMin + g.bbox.xLen : g.xform.x + (g.pod?.length ?? 1);
      const gy0 = hasBox ? g.bbox.yMin : g.xform.y;
      const gy1 = hasBox ? g.bbox.yMin + g.bbox.yLen : g.xform.y + 1;
      const gz0 = hasBox ? g.bbox.zMin : g.xform.z;
      const gz1 = hasBox ? g.bbox.zMin + g.bbox.zLen : g.xform.z + 1;
      minX = Math.min(minX, gx0);
      maxX = Math.max(maxX, gx1);
      minY = Math.min(minY, gy0);
      maxY = Math.max(maxY, gy1);
      minZ = Math.min(minZ, gz0);
      maxZ = Math.max(maxZ, gz1);
    }
    if (Number.isFinite(minX)) {
      computedBBox = {
        xMin: minX,
        xLen: Math.max(0.1, maxX - minX),
        yMin: minY,
        yLen: Math.max(0.1, maxY - minY),
        zMin: minZ,
        zLen: Math.max(0.1, maxZ - minZ),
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
