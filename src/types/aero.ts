/**
 * Domain types and runtime guard for `dist/aero_bundle.json`.
 */

export interface CompGeomEntry {
  name: string;
  theo_area_m2: number;
  wet_area_m2: number;
  theo_vol_m3: number;
  wet_vol_m3: number;
}

export interface ParasiteComponent {
  name: string;
  s_wet_m2: number;
  ff: number;
  re: number;
  cf: number;
  q: number;
  f_m2: number;
  cd0: number;
  pct_total: number;
}

export interface PolarPoint {
  aoa_deg: number;
  mach: number;
  cl_tot: number;
  cd_o: number;
  cd_i: number;
  cd_tot: number;
  l_over_d: number;
  cl_w: number;
  cd_w: number;
  lod_w: number;
  e: number;
  cm_y: number;
}

export interface ModelVariantData {
  prefix: string;
  comp_geom: {
    totals: CompGeomEntry;
    components: CompGeomEntry[];
  };
  parasite_drag: {
    conditions: {
      mach: number;
      altitude_m: number;
      vinf_m_s: number;
      s_ref_m2: number;
    };
    totals: {
      f_m2: number;
      cd0_form: number;
    };
    components: ParasiteComponent[];
  };
  polar_m080: PolarPoint[];
}

export interface AirframeRecord {
  name: string;
  tank_architecture: string;
  published_macro_dims: Record<string, number | string>;
  clean: ModelVariantData;
  lng: ModelVariantData;
}

export interface AeroBundle {
  schema_version: number;
  generated_at: string;
  openvsp_version: string;
  notes: string;
  airframes: Record<string, AirframeRecord>;
}

/**
 * Runtime structural check ensuring imported bundle JSON conforms to `AeroBundle`.
 */
export function validateAeroBundle(raw: unknown): AeroBundle {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Aero bundle payload must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schema_version !== 'number' || !obj.airframes || typeof obj.airframes !== 'object') {
    throw new Error('Aero bundle is missing schema_version or airframes map.');
  }
  const ids = Object.keys(obj.airframes as Record<string, unknown>);
  if (ids.length === 0) {
    throw new Error('Aero bundle contains zero airframe entries.');
  }
  return raw as AeroBundle;
}
