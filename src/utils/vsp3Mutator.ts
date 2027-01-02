/**
 * Safe What-If parameter mutation engine for both live 60 fps in-memory preview
 * and surgical DOMParser -> setAttribute('Value') -> XMLSerializer .vsp3 round-trip export.
 */

import type { ParsedVsp3Model, VspBBox, VspGeomNode } from '../types/vsp3';

export interface WhatIfParams {
  wingSpanScale: number;      // 0.80 .. 1.20
  wingSweepDeltaDeg: number;  // -12 .. +12
  wingThicknessScale: number; // 0.70 .. 1.30
  wingTaperScale: number;     // 0.75 .. 1.25
  fuselageLengthScale: number;// 0.85 .. 1.15
  fuselageWidthScale: number; // 0.85 .. 1.15
  fairingScale: number;       // 0.75 .. 1.25
  podScale: number;           // 0.75 .. 1.25
}

export const DEFAULT_WHAT_IF_PARAMS: WhatIfParams = {
  wingSpanScale: 1,
  wingSweepDeltaDeg: 0,
  wingThicknessScale: 1,
  wingTaperScale: 1,
  fuselageLengthScale: 1,
  fuselageWidthScale: 1,
  fairingScale: 1,
  podScale: 1,
};

export function isWhatIfModified(p: WhatIfParams): boolean {
  return (
    Math.abs(p.wingSpanScale - 1) > 1e-4 ||
    Math.abs(p.wingSweepDeltaDeg) > 1e-4 ||
    Math.abs(p.wingThicknessScale - 1) > 1e-4 ||
    Math.abs(p.wingTaperScale - 1) > 1e-4 ||
    Math.abs(p.fuselageLengthScale - 1) > 1e-4 ||
    Math.abs(p.fuselageWidthScale - 1) > 1e-4 ||
    Math.abs(p.fairingScale - 1) > 1e-4 ||
    Math.abs(p.podScale - 1) > 1e-4
  );
}

function recomputeAssemblyBBox(geoms: VspGeomNode[], fallback: VspBBox): VspBBox {
  if (geoms.length === 0) return fallback;
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  let zMin = Infinity;
  let zMax = -Infinity;

  for (const g of geoms) {
    xMin = Math.min(xMin, g.bbox.xMin);
    xMax = Math.max(xMax, g.bbox.xMin + g.bbox.xLen);
    const localYMin = g.symPlanarXZ ? -Math.max(Math.abs(g.bbox.yMin), Math.abs(g.bbox.yMin + g.bbox.yLen)) : g.bbox.yMin;
    const localYMax = g.symPlanarXZ ? Math.max(Math.abs(g.bbox.yMin), Math.abs(g.bbox.yMin + g.bbox.yLen)) : g.bbox.yMin + g.bbox.yLen;
    yMin = Math.min(yMin, localYMin);
    yMax = Math.max(yMax, localYMax);
    zMin = Math.min(zMin, g.bbox.zMin);
    zMax = Math.max(zMax, g.bbox.zMin + g.bbox.zLen);
  }

  return {
    xMin,
    xLen: Math.max(0.01, xMax - xMin),
    yMin,
    yLen: Math.max(0.01, yMax - yMin),
    zMin,
    zLen: Math.max(0.01, zMax - zMin),
  };
}

/**
 * Pure non-destructive geometry transform for instant 3D & physics updates.
 */
export function applyWhatIfToModel(base: ParsedVsp3Model, params: WhatIfParams): ParsedVsp3Model {
  if (!isWhatIfModified(params)) return base;

  const geoms: VspGeomNode[] = base.geoms.map((g) => {
    if (g.role === 'wing' && g.wingSections && g.wingSections.length > 0) {
      const wingSections = g.wingSections.map((s) => {
        const span = s.span * params.wingSpanScale;
        const projectedSpan = s.projectedSpan * params.wingSpanScale;
        const tipChord = s.tipChord * params.wingTaperScale;
        const sweepDeg = Math.max(-35, Math.min(60, s.sweepDeg + params.wingSweepDeltaDeg));
        const thickChord = Math.max(0.04, Math.min(0.28, s.curve.thickChord * params.wingThicknessScale));
        return {
          ...s,
          span,
          projectedSpan,
          tipChord,
          sweepDeg,
          curve: { ...s.curve, thickChord },
        };
      });
      const yLen = g.bbox.yLen * params.wingSpanScale;
      const yMin = g.symPlanarXZ ? -yLen * 0.5 : g.bbox.yMin * params.wingSpanScale;
      const sweepShift = Math.abs(Math.sin((params.wingSweepDeltaDeg * Math.PI) / 180) * yLen * 0.5);
      return {
        ...g,
        wingSections,
        bbox: {
          ...g.bbox,
          xLen: Math.max(0.1, g.bbox.xLen + sweepShift * Math.sign(params.wingSweepDeltaDeg)),
          yMin,
          yLen,
        },
      };
    }

    if (g.role === 'fuselage' && g.fuselageStations) {
      const fuselageStations = g.fuselageStations.map((st) => ({
        ...st,
        refLength: st.refLength * params.fuselageLengthScale,
        width: st.width * params.fuselageWidthScale,
        height: st.height * params.fuselageWidthScale,
      }));
      const xLen = g.bbox.xLen * params.fuselageLengthScale;
      const yLen = g.bbox.yLen * params.fuselageWidthScale;
      const zLen = g.bbox.zLen * params.fuselageWidthScale;
      const zCenter = g.bbox.zMin + g.bbox.zLen * 0.5;
      return {
        ...g,
        fuselageStations,
        bbox: {
          ...g.bbox,
          xLen,
          yMin: -yLen * 0.5,
          yLen,
          zMin: zCenter - zLen * 0.5,
          zLen,
        },
      };
    }

    if ((g.role === 'fairing' || g.role === 'cryo_tank') && g.fuselageStations) {
      const fuselageStations = g.fuselageStations.map((st) => ({
        ...st,
        width: st.width * params.fairingScale,
        height: st.height * params.fairingScale,
      }));
      const yLen = g.bbox.yLen * params.fairingScale;
      const zLen = g.bbox.zLen * params.fairingScale;
      return {
        ...g,
        fuselageStations,
        bbox: {
          ...g.bbox,
          yMin: -yLen * 0.5,
          yLen,
          zLen,
        },
      };
    }

    if (g.role === 'nacelle' && g.pod) {
      const length = g.pod.length * params.podScale;
      return {
        ...g,
        pod: { ...g.pod, length },
        bbox: {
          ...g.bbox,
          xLen: g.bbox.xLen * params.podScale,
          yLen: g.bbox.yLen * params.podScale,
          zLen: g.bbox.zLen * params.podScale,
        },
      };
    }

    // Shift empennage slightly with fuselage length changes to stay attached
    if (g.role === 'hstab' || g.role === 'vstab') {
      const dx = g.xform.x * (params.fuselageLengthScale - 1);
      return {
        ...g,
        xform: { ...g.xform, x: g.xform.x + dx },
        bbox: { ...g.bbox, xMin: g.bbox.xMin + dx },
      };
    }

    return g;
  });

  return {
    ...base,
    geoms,
    bbox: recomputeAssemblyBBox(geoms, base.bbox),
  };
}

function scaleParmAttr(el: Element | null | undefined, factor: number, minVal = 1e-4) {
  if (!el) return;
  const raw = Number(el.getAttribute('Value'));
  if (!Number.isFinite(raw)) return;
  el.setAttribute('Value', Math.max(minVal, raw * factor).toFixed(6));
}

function offsetParmAttr(el: Element | null | undefined, delta: number, minVal = -85, maxVal = 85) {
  if (!el) return;
  const raw = Number(el.getAttribute('Value'));
  if (!Number.isFinite(raw)) return;
  el.setAttribute('Value', Math.max(minVal, Math.min(maxVal, raw + delta)).toFixed(6));
}

/**
 * Surgically mutates original OpenVSP XML preserving untouched tags, User_Parms, and structure.
 */
export function mutateVsp3Xml(rawXml: string, params: WhatIfParams): string {
  if (!isWhatIfModified(params)) return rawXml;

  const doc = new DOMParser().parseFromString(rawXml, 'application/xml');
  if (doc.querySelector('parsererror')) return rawXml;

  const geomEls = Array.from(doc.getElementsByTagName('Geom'));
  for (const geom of geomEls) {
    const typeName = geom.querySelector('ParmContainer > GeomBase > TypeName')?.textContent?.trim() ??
      geom.getElementsByTagName('TypeName')[0]?.textContent?.trim() ?? '';
    const name = geom.querySelector('ParmContainer > Name')?.textContent?.trim() ??
      geom.getElementsByTagName('Name')[0]?.textContent?.trim() ?? '';
    const lower = name.toLowerCase();

    const isWing = typeName === 'Wing' && !lower.includes('stab') && !lower.includes('tail') && !lower.includes('fin');
    const isHOrVTail = typeName === 'Wing' && (lower.includes('stab') || lower.includes('tail') || lower.includes('fin'));
    const isFairingOrTank =
      (typeName === 'Fuselage' || typeName === 'Stack') &&
      (lower.includes('fair') || lower.includes('pod') || lower.includes('tank') || lower.includes('lng') || lower.includes('cryo'));
    const isFuselage = (typeName === 'Fuselage' || typeName === 'Stack') && !isFairingOrTank;
    const isPod = typeName === 'Pod';

    if (isWing) {
      for (const sec of Array.from(geom.getElementsByTagName('XSec'))) {
        const dp = sec.querySelector('XSec > ParmContainer > DriverGroup') ?? sec.getElementsByTagName('DriverGroup')[0];
        if (dp) {
          scaleParmAttr(dp.getElementsByTagName('Span')[0], params.wingSpanScale);
          scaleParmAttr(dp.getElementsByTagName('ProjectedSpan')[0], params.wingSpanScale);
          scaleParmAttr(dp.getElementsByTagName('Tip_Chord')[0], params.wingTaperScale);
          offsetParmAttr(dp.getElementsByTagName('Sweep')[0], params.wingSweepDeltaDeg, -35, 60);
        }
        const curve = sec.getElementsByTagName('XSecCurve')[0];
        if (curve) {
          scaleParmAttr(curve.getElementsByTagName('ThickChord')[0], params.wingThicknessScale, 0.04);
        }
      }
    } else if (isHOrVTail && Math.abs(params.fuselageLengthScale - 1) > 1e-4) {
      const xLoc = geom.getElementsByTagName('X_Rel_Location')[0];
      if (xLoc) {
        const cur = Number(xLoc.getAttribute('Value'));
        if (Number.isFinite(cur)) {
          xLoc.setAttribute('Value', (cur * params.fuselageLengthScale).toFixed(6));
        }
      }
    } else if (isFuselage) {
      scaleParmAttr(geom.getElementsByTagName('Length')[0], params.fuselageLengthScale);
      for (const curve of Array.from(geom.getElementsByTagName('XSecCurve'))) {
        scaleParmAttr(curve.getElementsByTagName('Ellipse_Width')[0], params.fuselageWidthScale);
        scaleParmAttr(curve.getElementsByTagName('Ellipse_Height')[0], params.fuselageWidthScale);
        scaleParmAttr(curve.getElementsByTagName('Super_Width')[0], params.fuselageWidthScale);
        scaleParmAttr(curve.getElementsByTagName('Super_Height')[0], params.fuselageWidthScale);
        scaleParmAttr(curve.getElementsByTagName('Circle_Diameter')[0], params.fuselageWidthScale);
      }
    } else if (isFairingOrTank) {
      for (const curve of Array.from(geom.getElementsByTagName('XSecCurve'))) {
        scaleParmAttr(curve.getElementsByTagName('Ellipse_Width')[0], params.fairingScale);
        scaleParmAttr(curve.getElementsByTagName('Ellipse_Height')[0], params.fairingScale);
        scaleParmAttr(curve.getElementsByTagName('Super_Width')[0], params.fairingScale);
        scaleParmAttr(curve.getElementsByTagName('Super_Height')[0], params.fairingScale);
      }
    } else if (isPod) {
      scaleParmAttr(geom.getElementsByTagName('Length')[0], params.podScale);
    }
  }

  return new XMLSerializer().serializeToString(doc);
}

export function downloadVsp3Xml(xml: string, fileName: string) {
  const safeName = fileName.endsWith('.vsp3') ? fileName : `${fileName}.vsp3`;
  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  URL.revokeObjectURL(url);
}
