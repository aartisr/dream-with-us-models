/**
 * Domain types for browser-parsed OpenVSP (.vsp3) XML assemblies.
 */

export type VspGeomType =
  | 'Fuselage'
  | 'Wing'
  | 'Pod'
  | 'Ellipsoid'
  | 'Stack'
  | 'Prop'
  | 'Unknown';

export type AeroPartRole =
  | 'fuselage'
  | 'fairing'
  | 'cryo_tank'
  | 'wing'
  | 'hstab'
  | 'vstab'
  | 'nacelle'
  | 'other';

export interface VspBBox {
  xMin: number;
  xLen: number;
  yMin: number;
  yLen: number;
  zMin: number;
  zLen: number;
}

export interface VspXForm {
  x: number;
  y: number;
  z: number;
  rxDeg: number;
  ryDeg: number;
  rzDeg: number;
  scale: number;
}

export type FuselageCurveType = 'Point' | 'Ellipse' | 'SuperEllipse' | 'Circle' | 'RoundedRectangle';

export interface FuselageStation {
  xLocPct: number;
  yLocPct: number;
  zLocPct: number;
  refLength: number;
  curveType: FuselageCurveType;
  width: number;
  height: number;
  superM: number;
  superN: number;
  superMBot: number;
  superNBot: number;
}

export interface AirfoilCurve {
  typeName: string;
  chord: number;
  camber: number;
  camberLoc: number;
  thickChord: number;
  invert: boolean;
  sharpTE: boolean;
}

export interface WingSectionSpec {
  span: number;
  projectedSpan: number;
  rootChord: number;
  tipChord: number;
  sweepDeg: number;
  sweepLocation: number;
  dihedralDeg: number;
  twistDeg: number;
  twistLocation: number;
  sectTessU: number;
  curve: AirfoilCurve;
}

export interface PodSpec {
  length: number;
  fineRatio: number;
}

export interface EllipsoidSpec {
  aRadius: number;
  bRadius: number;
  cRadius: number;
}

export interface PropSpec {
  diameter: number;
  numBlades: number;
}

export interface VspGeomNode {
  id: string;
  name: string;
  typeName: VspGeomType;
  rawTypeName: string;
  role: AeroPartRole;
  parentId: string;
  xform: VspXForm;
  symPlanarXZ: boolean;
  bbox: VspBBox;
  tessU: number;
  tessW: number;
  fuselageStations?: FuselageStation[];
  wingRootCurve?: AirfoilCurve;
  wingSections?: WingSectionSpec[];
  pod?: PodSpec;
  ellipsoid?: EllipsoidSpec;
  prop?: PropSpec;
}

export interface ParsedVsp3Model {
  fileName: string;
  vehicleName: string;
  vspVersion: string;
  bbox: VspBBox;
  geoms: VspGeomNode[];
}
