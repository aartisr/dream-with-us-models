/**
 * Pure TypeScript orthographic 3-View Engineering Blueprint projector.
 * Projects any parsed OpenVSP (.vsp3) model into crisp Top (X-Y), Side (X-Z), and Front (Y-Z)
 * vector silhouettes with CAD dimension lines and optional certification gate box overlays.
 */

import type { ParsedVsp3Model, VspGeomNode } from '../types/vsp3';
import type { CertificationRulePack } from './certificationRules';

const DEG2RAD = Math.PI / 180;

export interface ProjectedPolygon {
  points: Array<[number, number]>;
  fillRole: 'body' | 'wing' | 'fairing' | 'cryo' | 'nacelle' | 'tail';
  closed: boolean;
}

export interface BlueprintProjection {
  modelName: string;
  fileName: string;
  lengthM: number;
  spanM: number;
  heightM: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
  topPolys: ProjectedPolygon[];
  sidePolys: ProjectedPolygon[];
  frontPolys: ProjectedPolygon[];
}

function roleToFill(role: VspGeomNode['role']): ProjectedPolygon['fillRole'] {
  if (role === 'cryo_tank') return 'cryo';
  if (role === 'fairing') return 'fairing';
  if (role === 'nacelle') return 'nacelle';
  if (role === 'hstab' || role === 'vstab') return 'tail';
  if (role === 'wing') return 'wing';
  return 'body';
}

function rotatePoint(
  x: number,
  y: number,
  z: number,
  rxDeg: number,
  ryDeg: number,
  rzDeg: number
): [number, number, number] {
  let px = x;
  let py = y;
  let pz = z;

  if (Math.abs(rxDeg) > 1e-4) {
    const r = rxDeg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const ny = py * c - pz * s;
    const nz = py * s + pz * c;
    py = ny;
    pz = nz;
  }
  if (Math.abs(ryDeg) > 1e-4) {
    const r = ryDeg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const nx = px * c + pz * s;
    const nz = -px * s + pz * c;
    px = nx;
    pz = nz;
  }
  if (Math.abs(rzDeg) > 1e-4) {
    const r = rzDeg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const nx = px * c - py * s;
    const ny = px * s + py * c;
    px = nx;
    py = ny;
  }
  return [px, py, pz];
}

function transformPt(
  node: VspGeomNode,
  lx: number,
  ly: number,
  lz: number,
  mirrorY = false
): [number, number, number] {
  const s = node.xform.scale || 1;
  const [rx, ry, rz] = rotatePoint(
    lx * s,
    ly * s,
    lz * s,
    node.xform.rxDeg,
    node.xform.ryDeg,
    node.xform.rzDeg
  );
  const wx = node.xform.x + rx;
  const wy = node.xform.y + ry;
  const wz = node.xform.z + rz;
  return mirrorY ? [wx, -wy, wz] : [wx, wy, wz];
}

function projectNode(
  node: VspGeomNode,
  mirrorY: boolean,
  topOut: ProjectedPolygon[],
  sideOut: ProjectedPolygon[],
  frontOut: ProjectedPolygon[]
) {
  const fillRole = roleToFill(node.role);

  if ((node.typeName === 'Fuselage' || node.typeName === 'Stack') && node.fuselageStations && node.fuselageStations.length >= 2) {
    const topLeft: Array<[number, number]> = [];
    const topRight: Array<[number, number]> = [];
    const sideUpper: Array<[number, number]> = [];
    const sideLower: Array<[number, number]> = [];

    let maxW = 0;
    let maxH = 0;
    let maxStationCy = 0;
    let maxStationCz = 0;

    for (const s of node.fuselageStations) {
      const lx = s.xLocPct * s.refLength;
      const ly = s.yLocPct * s.refLength;
      const lz = s.zLocPct * s.refLength;
      const hw = Math.max(0.02, s.width * 0.5);
      const hh = Math.max(0.02, s.height * 0.5);

      const pL = transformPt(node, lx, ly - hw, lz, mirrorY);
      const pR = transformPt(node, lx, ly + hw, lz, mirrorY);
      const pU = transformPt(node, lx, ly, lz + hh, mirrorY);
      const pD = transformPt(node, lx, ly, lz - hh, mirrorY);

      topLeft.push([pL[0], pL[1]]);
      topRight.unshift([pR[0], pR[1]]);
      sideUpper.push([pU[0], pU[2]]);
      sideLower.unshift([pD[0], pD[2]]);

      if (s.width * s.height > maxW * maxH) {
        maxW = s.width;
        maxH = s.height;
        const cPt = transformPt(node, lx, ly, lz, mirrorY);
        maxStationCy = cPt[1];
        maxStationCz = cPt[2];
      }
    }

    topOut.push({ points: [...topLeft, ...topRight], fillRole, closed: true });
    sideOut.push({ points: [...sideUpper, ...sideLower], fillRole, closed: true });

    // Front silhouette ellipse
    const frontPts: Array<[number, number]> = [];
    const segs = 28;
    const rx = Math.max(0.05, maxW * 0.5 * (node.xform.scale || 1));
    const rz = Math.max(0.05, maxH * 0.5 * (node.xform.scale || 1));
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      frontPts.push([maxStationCy + rx * Math.sin(a), maxStationCz + rz * Math.cos(a)]);
    }
    frontOut.push({ points: frontPts, fillRole, closed: true });
    return;
  }

  if (node.typeName === 'Wing' && node.wingSections && node.wingSections.length > 0) {
    const stations: Array<{ le: [number, number, number]; chord: number; tc: number; dihDeg: number }> = [
      {
        le: [0, 0, 0],
        chord: node.wingSections[0].rootChord,
        tc: node.wingRootCurve?.thickChord ?? 0.12,
        dihDeg: node.wingSections[0].dihedralDeg,
      },
    ];

    let curX = 0;
    let curY = 0;
    let curZ = 0;
    for (const sec of node.wingSections) {
      const dihRad = sec.dihedralDeg * DEG2RAD;
      const sweepRad = sec.sweepDeg * DEG2RAD;
      const dy = sec.span * Math.cos(dihRad);
      const dz = sec.span * Math.sin(dihRad);
      const anchorRootX = curX + sec.sweepLocation * sec.rootChord;
      const anchorTipX = anchorRootX + sec.span * Math.tan(sweepRad);
      curX = anchorTipX - sec.sweepLocation * sec.tipChord;
      curY += dy;
      curZ += dz;
      stations.push({
        le: [curX, curY, curZ],
        chord: sec.tipChord,
        tc: sec.curve.thickChord,
        dihDeg: sec.dihedralDeg,
      });
    }

    const leTop: Array<[number, number]> = [];
    const teTop: Array<[number, number]> = [];
    const leSide: Array<[number, number]> = [];
    const teSide: Array<[number, number]> = [];
    const frontUpper: Array<[number, number]> = [];
    const frontLower: Array<[number, number]> = [];

    for (const st of stations) {
      const leW = transformPt(node, st.le[0], st.le[1], st.le[2], mirrorY);
      const teW = transformPt(node, st.le[0] + st.chord, st.le[1], st.le[2], mirrorY);
      const halfThick = st.chord * Math.max(0.03, st.tc) * 0.5;
      const dihRad = st.dihDeg * DEG2RAD;
      const ny = -Math.sin(dihRad) * halfThick;
      const nz = Math.cos(dihRad) * halfThick;

      const uW = transformPt(node, st.le[0] + st.chord * 0.3, st.le[1] + ny, st.le[2] + nz, mirrorY);
      const dW = transformPt(node, st.le[0] + st.chord * 0.3, st.le[1] - ny, st.le[2] - nz, mirrorY);

      leTop.push([leW[0], leW[1]]);
      teTop.unshift([teW[0], teW[1]]);
      leSide.push([leW[0], leW[2]]);
      teSide.unshift([teW[0], teW[2]]);
      frontUpper.push([uW[1], uW[2]]);
      frontLower.unshift([dW[1], dW[2]]);
    }

    topOut.push({ points: [...leTop, ...teTop], fillRole, closed: true });
    sideOut.push({ points: [...leSide, ...teSide], fillRole, closed: true });
    frontOut.push({ points: [...frontUpper, ...frontLower], fillRole, closed: true });
    return;
  }

  if (node.typeName === 'Pod') {
    const length = node.pod?.length ?? Math.max(0.2, node.bbox.xLen || 4);
    const fineRatio = node.pod?.fineRatio ?? 4;
    const maxR = Math.max(0.08, length / Math.max(0.5, fineRatio));
    const steps = 16;

    const topL: Array<[number, number]> = [];
    const topR: Array<[number, number]> = [];
    const sideU: Array<[number, number]> = [];
    const sideD: Array<[number, number]> = [];

    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const lx = u * length;
      const r =
        node.role === 'cryo_tank'
          ? maxR * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (Math.abs(u - 0.5) - 0.3) / 0.2), 2)))
          : maxR * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 0.58);
      const safeR = Math.max(0.04, r);
      const pL = transformPt(node, lx, -safeR, 0, mirrorY);
      const pR = transformPt(node, lx, safeR, 0, mirrorY);
      const pU = transformPt(node, lx, 0, safeR, mirrorY);
      const pD = transformPt(node, lx, 0, -safeR, mirrorY);
      topL.push([pL[0], pL[1]]);
      topR.unshift([pR[0], pR[1]]);
      sideU.push([pU[0], pU[2]]);
      sideD.unshift([pD[0], pD[2]]);
    }

    topOut.push({ points: [...topL, ...topR], fillRole, closed: true });
    sideOut.push({ points: [...sideU, ...sideD], fillRole, closed: true });

    const cW = transformPt(node, length * 0.5, 0, 0, mirrorY);
    const rW = maxR * (node.xform.scale || 1);
    const frontPts: Array<[number, number]> = [];
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2;
      frontPts.push([cW[1] + rW * Math.sin(a), cW[2] + rW * Math.cos(a)]);
    }
    frontOut.push({ points: frontPts, fillRole, closed: true });
    return;
  }

  // Ellipsoid / Prop / fallback bounding box
  const b = node.bbox;
  const x0 = b.xMin;
  const x1 = b.xMin + Math.max(0.2, b.xLen);
  const y0 = mirrorY ? -(b.yMin + Math.max(0.2, b.yLen)) : b.yMin;
  const y1 = mirrorY ? -b.yMin : b.yMin + Math.max(0.2, b.yLen);
  const z0 = b.zMin;
  const z1 = b.zMin + Math.max(0.2, b.zLen);

  topOut.push({ points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fillRole, closed: true });
  sideOut.push({ points: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], fillRole, closed: true });
  frontOut.push({ points: [[y0, z0], [y1, z0], [y1, z1], [y0, z1]], fillRole, closed: true });
}

export function projectVsp3Blueprint(model: ParsedVsp3Model): BlueprintProjection {
  const topPolys: ProjectedPolygon[] = [];
  const sidePolys: ProjectedPolygon[] = [];
  const frontPolys: ProjectedPolygon[] = [];

  // Sort back-to-front visually: wings first, then fuselages, then fairings/cryo/nacelles
  const drawOrder: Record<VspGeomNode['role'], number> = {
    wing: 1,
    hstab: 1,
    vstab: 2,
    fuselage: 3,
    fairing: 4,
    cryo_tank: 5,
    nacelle: 6,
    other: 2,
  };
  const sorted = [...model.geoms].sort((a, b) => drawOrder[a.role] - drawOrder[b.role]);

  for (const node of sorted) {
    projectNode(node, false, topPolys, sidePolys, frontPolys);
    if (node.symPlanarXZ) {
      projectNode(node, true, topPolys, sidePolys, frontPolys);
    }
  }

  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  let zMin = Infinity;
  let zMax = -Infinity;

  for (const poly of topPolys) {
    for (const [x, y] of poly.points) {
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
  }
  for (const poly of sidePolys) {
    for (const [, z] of poly.points) {
      if (z < zMin) zMin = z;
      if (z > zMax) zMax = z;
    }
  }

  if (!Number.isFinite(xMin)) {
    xMin = model.bbox.xMin;
    xMax = model.bbox.xMin + Math.max(1, model.bbox.xLen);
    yMin = model.bbox.yMin;
    yMax = model.bbox.yMin + Math.max(1, model.bbox.yLen);
    zMin = model.bbox.zMin;
    zMax = model.bbox.zMin + Math.max(1, model.bbox.zLen);
  }

  return {
    modelName: model.vehicleName,
    fileName: model.fileName,
    lengthM: Math.max(0.1, xMax - xMin),
    spanM: Math.max(0.1, yMax - yMin),
    heightM: Math.max(0.1, zMax - zMin),
    xMin,
    xMax,
    yMin,
    yMax,
    zMin,
    zMax,
    topPolys,
    sidePolys,
    frontPolys,
  };
}

/**
 * Exports an SVG DOM element to a crisp vector `.svg` download or 2x raster `.png` download.
 */
export function downloadSvgElement(svgEl: SVGSVGElement, fileName: string) {
  const serializer = new XMLSerializer();
  const raw = serializer.serializeToString(svgEl);
  const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.svg') ? fileName : `${fileName}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadSvgAsPng(svgEl: SVGSVGElement, fileName: string, scale = 2) {
  const serializer = new XMLSerializer();
  const raw = serializer.serializeToString(svgEl);
  const svgBlob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const vb = svgEl.viewBox.baseVal;
    const w = (vb.width || 1000) * scale;
    const h = (vb.height || 660) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = fileName.endsWith('.png') ? fileName : `${fileName}.png`;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export function computeGateBoxForView(
  proj: BlueprintProjection,
  pack: CertificationRulePack | null
): { halfSpan: number; maxHeight: number | null; maxLength: number | null } | null {
  if (!pack) return null;
  return {
    halfSpan: pack.maxSpanM * 0.5,
    maxHeight: pack.maxHeightM,
    maxLength: pack.maxLengthM,
  };
}
