/**
 * Pure Three.js BufferGeometry lofting builders for OpenVSP Fuselage, Wing, and Pod components.
 * Coordinate convention before root transform: OpenVSP native (+X aft, +Y starboard, +Z up).
 */

import * as THREE from 'three';
import type { AirfoilCurve, FuselageStation, VspGeomNode } from '../types/vsp3';

const DEG2RAD = Math.PI / 180;

/**
 * Monotone cubic Hermite interpolation (Fritsch-Carlson) for smooth nose/tail fairing lofting
 * without overshoot on flat cylindrical cabin sections.
 */
function createMonotoneInterpolator(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  if (n === 0) return () => 0;
  if (n === 1) return () => ys[0];

  const dxs: number[] = [];
  const dys: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = Math.max(1e-6, xs[i + 1] - xs[i]);
    const dy = ys[i + 1] - ys[i];
    dxs.push(dx);
    dys.push(dy);
    slopes.push(dy / dx);
  }

  const m: number[] = new Array(n).fill(0);
  m[0] = slopes[0];
  m[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 * s1 <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dxs[i] + dxs[i - 1];
      const w2 = dxs[i] + 2 * dxs[i - 1];
      m[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
    }
  }

  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];

    let lo = 0;
    let hi = n - 2;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (x < xs[mid]) hi = mid - 1;
      else if (x > xs[mid + 1]) lo = mid + 1;
      else {
        lo = mid;
        break;
      }
    }
    const i = Math.min(n - 2, Math.max(0, lo));
    const h = dxs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1];
  };
}

export interface BuiltGeomPair {
  surface: THREE.BufferGeometry;
  wire: THREE.BufferGeometry;
}

/**
 * Builds a clean OpenVSP-style structured U/W quad wireframe from lofted rings
 * without diagonal triangle clutter or angle-threshold dropouts on curved bodies.
 */
function buildCadWireGeometry(
  rings: THREE.Vector3[][],
  maxRingsDisplayed = 24,
  maxLongLines = 16
): THREE.BufferGeometry {
  const numRings = rings.length;
  const ringPts = rings[0]?.length ?? 0;
  const linePositions: number[] = [];

  if (numRings < 2 || ringPts < 3) {
    const empty = new THREE.BufferGeometry();
    empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    return empty;
  }

  // 1. Cross-section / airfoil ribs (always include first and last station)
  const ringStep = Math.max(1, Math.floor((numRings - 1) / maxRingsDisplayed));
  const selectedRings = new Set<number>([0, numRings - 1]);
  for (let i = 0; i < numRings; i += ringStep) {
    selectedRings.add(i);
  }
  for (const i of selectedRings) {
    const ring = rings[i];
    for (let j = 0; j < ringPts - 1; j += 1) {
      const a = ring[j];
      const b = ring[j + 1];
      linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }

  // 2. Longitudinal stringers / spanwise spars (always include seam j=0 and opposite j=mid)
  const uStep = Math.max(1, Math.floor((ringPts - 1) / maxLongLines));
  const selectedU = new Set<number>([0, Math.floor((ringPts - 1) / 2)]);
  for (let j = 0; j < ringPts - 1; j += uStep) {
    selectedU.add(j);
  }
  for (const j of selectedU) {
    for (let i = 0; i < numRings - 1; i += 1) {
      const a = rings[i][j];
      const b = rings[i + 1][j];
      linePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }

  const wireGeom = new THREE.BufferGeometry();
  wireGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  return wireGeom;
}

/**
 * Evaluates a lofted tube from parallel cross-section rings into an indexed BufferGeometry
 * plus a matching structured quad-grid CAD wireframe.
 */
function buildLoftedRingsGeometry(
  rings: THREE.Vector3[][],
  closeCaps = true,
  maxRingsDisplayed = 24,
  maxLongLines = 16
): BuiltGeomPair {
  const numRings = rings.length;
  const ringPts = rings[0]?.length ?? 0;
  if (numRings < 2 || ringPts < 3) {
    return {
      surface: new THREE.BufferGeometry(),
      wire: new THREE.BufferGeometry(),
    };
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < numRings; i += 1) {
    const u = i / (numRings - 1);
    for (let j = 0; j < ringPts; j += 1) {
      const p = rings[i][j];
      positions.push(p.x, p.y, p.z);
      uvs.push(u, j / (ringPts - 1));
    }
  }

  for (let i = 0; i < numRings - 1; i += 1) {
    const rowA = i * ringPts;
    const rowB = (i + 1) * ringPts;
    for (let j = 0; j < ringPts - 1; j += 1) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      indices.push(a, b, c, a, c, d);
    }
  }

  if (closeCaps) {
    // Nose cap (ring 0, outward -X)
    const noseCenterIdx = positions.length / 3;
    const noseCenter = new THREE.Vector3();
    for (let j = 0; j < ringPts - 1; j += 1) noseCenter.add(rings[0][j]);
    noseCenter.divideScalar(ringPts - 1);
    positions.push(noseCenter.x, noseCenter.y, noseCenter.z);
    uvs.push(0, 0.5);
    for (let j = 0; j < ringPts - 1; j += 1) {
      indices.push(noseCenterIdx, j + 1, j);
    }

    // Tail cap (last ring, outward +X)
    const tailCenterIdx = positions.length / 3;
    const tailRing = rings[numRings - 1];
    const tailCenter = new THREE.Vector3();
    for (let j = 0; j < ringPts - 1; j += 1) tailCenter.add(tailRing[j]);
    tailCenter.divideScalar(ringPts - 1);
    positions.push(tailCenter.x, tailCenter.y, tailCenter.z);
    uvs.push(1, 0.5);
    const base = (numRings - 1) * ringPts;
    for (let j = 0; j < ringPts - 1; j += 1) {
      indices.push(tailCenterIdx, base + j, base + j + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  return {
    surface: geom,
    wire: buildCadWireGeometry(rings, maxRingsDisplayed, maxLongLines),
  };
}

export function buildFuselageGeometry(node: VspGeomNode, highDetail: boolean): BuiltGeomPair {
  const stations: FuselageStation[] = node.fuselageStations ?? [];
  if (stations.length < 2) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    return { surface: box, wire: new THREE.EdgesGeometry(box, 10) };
  }

  const xs = stations.map((s) => s.xLocPct * s.refLength);
  const ys = stations.map((s) => s.yLocPct * s.refLength);
  const zs = stations.map((s) => s.zLocPct * s.refLength);
  const widths = stations.map((s) => Math.max(0.02, s.width));
  const heights = stations.map((s) => Math.max(0.02, s.height));
  const mTops = stations.map((s) => s.superM);
  const nTops = stations.map((s) => s.superN);
  const mBots = stations.map((s) => s.superMBot);
  const nBots = stations.map((s) => s.superNBot);

  const interpY = createMonotoneInterpolator(xs, ys);
  const interpZ = createMonotoneInterpolator(xs, zs);
  const interpW = createMonotoneInterpolator(xs, widths);
  const interpH = createMonotoneInterpolator(xs, heights);
  const interpMTop = createMonotoneInterpolator(xs, mTops);
  const interpNTop = createMonotoneInterpolator(xs, nTops);
  const interpMBot = createMonotoneInterpolator(xs, mBots);
  const interpNBot = createMonotoneInterpolator(xs, nBots);

  const subPerSeg = highDetail ? 6 : 3;
  const ringSegs = highDetail ? 40 : 24;

  const sampleXs: number[] = [];
  for (let i = 0; i < stations.length - 1; i += 1) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const steps = Math.abs(widths[i + 1] - widths[i]) < 1e-3 && Math.abs(heights[i + 1] - heights[i]) < 1e-3
      ? 2
      : subPerSeg;
    for (let k = 0; k < steps; k += 1) {
      sampleXs.push(x0 + ((x1 - x0) * k) / steps);
    }
  }
  sampleXs.push(xs[xs.length - 1]);

  const rings: THREE.Vector3[][] = [];
  for (const x of sampleXs) {
    const cy = interpY(x);
    const cz = interpZ(x);
    const rx = Math.max(0.01, interpW(x) * 0.5);
    const rz = Math.max(0.01, interpH(x) * 0.5);
    const mTop = Math.max(1.2, interpMTop(x));
    const nTop = Math.max(1.2, interpNTop(x));
    const mBot = Math.max(1.2, interpMBot(x));
    const nBot = Math.max(1.2, interpNBot(x));

    const ring: THREE.Vector3[] = [];
    for (let j = 0; j <= ringSegs; j += 1) {
      const theta = (j / ringSegs) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const m = cosT >= 0 ? mTop : mBot;
      const n = cosT >= 0 ? nTop : nBot;
      const py = cy + rx * Math.sign(sinT) * Math.pow(Math.abs(sinT), 2 / m);
      const pz = cz + rz * Math.sign(cosT) * Math.pow(Math.abs(cosT), 2 / n);
      ring.push(new THREE.Vector3(x, py, pz));
    }
    rings.push(ring);
  }

  return buildLoftedRingsGeometry(rings, true, 26, 16);
}

export function buildPodGeometry(node: VspGeomNode, highDetail: boolean): BuiltGeomPair {
  const length = node.pod?.length ?? (node.bbox.xLen || 4);
  const fineRatio = node.pod?.fineRatio ?? 4;
  const maxR = Math.max(0.05, length / Math.max(0.4, fineRatio));

  const axialSteps = highDetail ? 36 : 22;
  const ringSegs = highDetail ? 36 : 22;
  const isCryoTank = node.role === 'cryo_tank';

  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= axialSteps; i += 1) {
    // Cosine-clustered ends for crisp dome/lip curvature
    const rawU = i / axialSteps;
    const u = 0.5 * (1 - Math.cos(Math.PI * rawU));
    const x = u * length;

    let r = 0;
    if (isCryoTank) {
      // Cryogenic cylindrical pressure vessel with smooth torispherical domes (matches Length & D=2*maxR)
      const domeFrac = Math.min(0.28, (maxR * 1.15) / length);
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
      // Streamlined turbofan / aerodynamic Sears-Haack pod profile peaking near u=0.35
      // Normalized so max(r) == maxR cleanly
      const shaped = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 0.58);
      r = maxR * shaped;
    }

    r = Math.max(0.015, r);
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j <= ringSegs; j += 1) {
      const theta = (j / ringSegs) * Math.PI * 2;
      ring.push(new THREE.Vector3(x, r * Math.sin(theta), r * Math.cos(theta)));
    }
    rings.push(ring);
  }

  return buildLoftedRingsGeometry(rings, true, 18, 14);
}

/**
 * Generates closed perimeter points for a NACA 4-digit airfoil in normalized (x/c, z/c):
 * Starts at TE (1, 0), traces upper surface -> LE (0, 0) -> lower surface -> TE (1, 0).
 */
function sampleNaca4Perimeter(curve: AirfoilCurve, halfSamples: number): Array<{ x: number; z: number }> {
  const m = curve.camber;
  const p = Math.min(0.95, Math.max(0.05, curve.camberLoc));
  const t = Math.max(0.01, curve.thickChord);
  const a4 = curve.sharpTE ? -0.1036 : -0.1015;
  const invertSign = curve.invert ? -1 : 1;

  const evalStation = (u: number) => {
    const yt =
      5 *
      t *
      (0.2969 * Math.sqrt(u) -
        0.126 * u -
        0.3516 * u * u +
        0.2843 * u * u * u +
        a4 * u * u * u * u);

    let yc = 0;
    let dyc = 0;
    if (Math.abs(m) > 1e-6) {
      if (u < p) {
        yc = (m / (p * p)) * (2 * p * u - u * u);
        dyc = ((2 * m) / (p * p)) * (p - u);
      } else {
        yc = (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * u - u * u);
        dyc = ((2 * m) / ((1 - p) * (1 - p))) * (p - u);
      }
    }
    const theta = Math.atan(dyc);
    return {
      xu: u - yt * Math.sin(theta),
      zu: (yc + yt * Math.cos(theta)) * invertSign,
      xl: u + yt * Math.sin(theta),
      zl: (yc - yt * Math.cos(theta)) * invertSign,
    };
  };

  const upper: Array<{ x: number; z: number }> = [];
  const lower: Array<{ x: number; z: number }> = [];

  // TE (u=1) -> LE (u=0) along upper, then LE -> TE along lower
  for (let i = 0; i <= halfSamples; i += 1) {
    const beta = (i / halfSamples) * Math.PI * 0.5;
    // Cosine clustered near LE (u=0) and TE (u=1)
    const u = Math.pow(Math.cos(beta), 2);
    const pt = evalStation(u);
    upper.push({ x: pt.xu, z: pt.zu });
  }
  for (let i = 1; i <= halfSamples; i += 1) {
    const beta = (i / halfSamples) * Math.PI * 0.5;
    const u = Math.pow(Math.sin(beta), 2);
    const pt = evalStation(u);
    lower.push({ x: pt.xl, z: pt.zl });
  }

  return [...upper, ...lower];
}

export function buildWingGeometry(node: VspGeomNode, highDetail: boolean): BuiltGeomPair {
  const sections = node.wingSections ?? [];
  const rootCurve = node.wingRootCurve;
  if (sections.length === 0 || !rootCurve) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    return { surface: box, wire: new THREE.EdgesGeometry(box, 10) };
  }

  const halfSamples = highDetail ? 22 : 14;
  interface StationPlacement {
    lePos: THREE.Vector3;
    chord: number;
    twistRad: number;
    twistLoc: number;
    dihedralDeg: number;
    curve: AirfoilCurve;
  }

  const placements: StationPlacement[] = [
    {
      lePos: new THREE.Vector3(0, 0, 0),
      chord: sections[0].rootChord || rootCurve.chord,
      twistRad: 0,
      twistLoc: sections[0].twistLocation,
      dihedralDeg: sections[0].dihedralDeg,
      curve: rootCurve,
    },
  ];

  let curLE = new THREE.Vector3(0, 0, 0);
  for (const sec of sections) {
    const dihRad = sec.dihedralDeg * DEG2RAD;
    const sweepRad = sec.sweepDeg * DEG2RAD;
    const dy = sec.span * Math.cos(dihRad);
    const dz = sec.span * Math.sin(dihRad);

    // OpenVSP sweeps along Sweep_Location chord fraction across the section span
    const sweepAnchorRootX = curLE.x + sec.sweepLocation * sec.rootChord;
    const sweepAnchorTipX = sweepAnchorRootX + sec.span * Math.tan(sweepRad);
    const tipLeX = sweepAnchorTipX - sec.sweepLocation * sec.tipChord;

    curLE = new THREE.Vector3(tipLeX, curLE.y + dy, curLE.z + dz);
    placements.push({
      lePos: curLE.clone(),
      chord: sec.tipChord,
      twistRad: -sec.twistDeg * DEG2RAD,
      twistLoc: sec.twistLocation,
      dihedralDeg: sec.dihedralDeg,
      curve: sec.curve,
    });
  }

  // Subdivide each panel smoothly along span so shaded normals & wireframes stay crisp
  const rings: THREE.Vector3[][] = [];
  for (let sIdx = 0; sIdx < placements.length - 1; sIdx += 1) {
    const a = placements[sIdx];
    const b = placements[sIdx + 1];
    const spanSteps = highDetail ? 4 : 2;
    const secDihRad = b.dihedralDeg * DEG2RAD;

    const perimA = sampleNaca4Perimeter(a.curve, halfSamples);
    const perimB = sampleNaca4Perimeter(b.curve, halfSamples);

    const startStep = sIdx === 0 ? 0 : 1;
    for (let k = startStep; k <= spanSteps; k += 1) {
      const f = k / spanSteps;
      const le = new THREE.Vector3().lerpVectors(a.lePos, b.lePos, f);
      const chord = THREE.MathUtils.lerp(a.chord, b.chord, f);
      const twist = THREE.MathUtils.lerp(a.twistRad, b.twistRad, f);
      const twistLoc = THREE.MathUtils.lerp(a.twistLoc, b.twistLoc, f);
      const cosTw = Math.cos(twist);
      const sinTw = Math.sin(twist);
      const cosDih = Math.cos(secDihRad);
      const sinDih = Math.sin(secDihRad);

      const ring: THREE.Vector3[] = [];
      for (let j = 0; j < perimA.length; j += 1) {
        const uNorm = THREE.MathUtils.lerp(perimA[j].x, perimB[j].x, f);
        const zNorm = THREE.MathUtils.lerp(perimA[j].z, perimB[j].z, f);
        // Apply incidence/twist about Twist_Location
        const dx = (uNorm - twistLoc) * chord;
        const dz = zNorm * chord;
        const tx = dx * cosTw - dz * sinTw + twistLoc * chord;
        const tz = dx * sinTw + dz * cosTw;
        // Tilt section thickness normal to dihedral plane (winglets at 78° stay crisp!)
        const wy = -tz * sinDih;
        const wz = tz * cosDih;
        ring.push(new THREE.Vector3(le.x + tx, le.y + wy, le.z + wz));
      }
      rings.push(ring);
    }
  }

  return buildLoftedRingsGeometry(rings, true, 16, 10);
}

/**
 * Mirrors an indexed BufferGeometry across the OpenVSP XZ plane (Y -> -Y)
 * while reversing triangle winding so front faces remain outward-pointing.
 */
export function createMirroredXZGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const cloned = source.clone();
  const pos = cloned.attributes.position as THREE.BufferAttribute | undefined;
  if (pos) {
    for (let i = 0; i < pos.count; i += 1) {
      pos.setY(i, -pos.getY(i));
    }
    pos.needsUpdate = true;
  }
  const index = cloned.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
  cloned.computeVertexNormals();
  return cloned;
}

/**
 * Mirrors a LineSegments BufferGeometry across the OpenVSP XZ plane (Y -> -Y).
 */
export function createMirroredXZWireGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const cloned = source.clone();
  const pos = cloned.attributes.position as THREE.BufferAttribute | undefined;
  if (pos) {
    for (let i = 0; i < pos.count; i += 1) {
      pos.setY(i, -pos.getY(i));
    }
    pos.needsUpdate = true;
  }
  return cloned;
}

export function buildGeomNodeGeometry(node: VspGeomNode, highDetail: boolean): BuiltGeomPair {
  if (node.typeName === 'Fuselage') {
    return buildFuselageGeometry(node, highDetail);
  }
  if (node.typeName === 'Wing') {
    return buildWingGeometry(node, highDetail);
  }
  if (node.typeName === 'Pod') {
    return buildPodGeometry(node, highDetail);
  }
  const { xLen, yLen, zLen } = node.bbox;
  const box = new THREE.BoxGeometry(Math.max(0.5, xLen), Math.max(0.5, yLen), Math.max(0.5, zLen));
  return { surface: box, wire: new THREE.EdgesGeometry(box, 10) };
}
