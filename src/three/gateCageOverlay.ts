/**
 * Builds a clean, axis-colored Three.js wireframe airport gate / certification envelope cage.
 * Seated flush at the hangar ground plane (y = 0) and centered around the aircraft X/Z center.
 */

import * as THREE from 'three';
import { type CertificationRulePack, evaluateRulePack } from '../utils/certificationRules';

const PASS_COLOR = 0x059669; // emerald-600
const FAIL_COLOR = 0xdc2626; // red-600
const REF_COLOR = 0x64748b; // slate-500

export interface GateCageHandle {
  group: THREE.Group;
  dispose: () => void;
}

function makeAxisDashedSegments(
  points: number[],
  colorHex: number,
  opacity = 0.72
): THREE.LineSegments {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const mat = new THREE.LineDashedMaterial({
    color: colorHex,
    dashSize: 1.2,
    gapSize: 0.65,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geom, mat);
  lines.computeLineDistances();
  lines.renderOrder = 10;
  return lines;
}

export function buildGateCageOverlay(
  pack: CertificationRulePack,
  modelBox: THREE.Box3
): GateCageHandle {
  const group = new THREE.Group();
  group.name = `GateCage_${pack.id}`;

  const modelSize = new THREE.Vector3();
  const modelCenter = new THREE.Vector3();
  modelBox.getSize(modelSize);
  modelBox.getCenter(modelCenter);

  // Three.js world frame: X = length, Y = height, Z = wingspan
  const actualLength = modelSize.x;
  const actualHeight = modelSize.y;
  const actualSpan = modelSize.z;

  const evalResult = evaluateRulePack(pack, {
    spanM: actualSpan,
    heightM: actualHeight,
    lengthM: actualLength,
  });

  const spanAxis = evalResult.axes.find((a) => a.axis === 'span')!;
  const heightAxis = evalResult.axes.find((a) => a.axis === 'height')!;
  const lengthAxis = evalResult.axes.find((a) => a.axis === 'length')!;

  const halfLen = (pack.maxLengthM ?? Math.max(actualLength * 1.15, 20)) * 0.5;
  const halfSpan = pack.maxSpanM * 0.5;
  const y0 = 0.02;
  const y1 = pack.maxHeightM ?? Math.max(actualHeight * 1.25, 10);

  const cx = modelCenter.x;
  const cz = modelCenter.z;

  const x0 = cx - halfLen;
  const x1 = cx + halfLen;
  const z0 = cz - halfSpan;
  const z1 = cz + halfSpan;

  const createdLines: THREE.LineSegments[] = [];

  // Span limit walls (Z = ±halfSpan) — vertical corner posts + top/bottom edge rails running along X
  const spanPts = [
    x0, y0, z0, x1, y0, z0,
    x0, y0, z1, x1, y0, z1,
    x0, y1, z0, x1, y1, z0,
    x0, y1, z1, x1, y1, z1,
  ];
  createdLines.push(makeAxisDashedSegments(spanPts, spanAxis.pass ? PASS_COLOR : FAIL_COLOR, 0.85));

  // Height ceiling cross-beams along Z (when pack specifies maxHeightM)
  const ceilingPts = [
    x0, y1, z0, x0, y1, z1,
    x1, y1, z0, x1, y1, z1,
    cx, y1, z0, cx, y1, z1,
  ];
  createdLines.push(
    makeAxisDashedSegments(
      ceilingPts,
      pack.maxHeightM !== null ? (heightAxis.pass ? PASS_COLOR : FAIL_COLOR) : REF_COLOR,
      pack.maxHeightM !== null ? 0.78 : 0.28
    )
  );

  // Length end edges & vertical corner stanchions
  const endPts = [
    x0, y0, z0, x0, y0, z1,
    x1, y0, z0, x1, y0, z1,
    x0, y0, z0, x0, y1, z0,
    x0, y0, z1, x0, y1, z1,
    x1, y0, z0, x1, y1, z0,
    x1, y0, z1, x1, y1, z1,
  ];
  createdLines.push(
    makeAxisDashedSegments(
      endPts,
      pack.maxLengthM !== null ? (lengthAxis.pass ? PASS_COLOR : FAIL_COLOR) : REF_COLOR,
      pack.maxLengthM !== null ? 0.65 : 0.28
    )
  );

  for (const line of createdLines) {
    group.add(line);
  }

  return {
    group,
    dispose: () => {
      for (const line of createdLines) {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
    },
  };
}
