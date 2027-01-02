/**
 * Structured CSV table exporters and portable Workspace JSON export/import helpers.
 */

import type { ModelVariantData } from '../types/aero';

function triggerDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCompGeomCsv(variant: ModelVariantData, slug: string) {
  const header = 'Name,TheoArea_m2,WetArea_m2,TheoVol_m3,WetVol_m3';
  const rows = variant.comp_geom.components.map(
    (c) =>
      `"${c.name.replace(/"/g, '""')}",${c.theo_area_m2.toFixed(4)},${c.wet_area_m2.toFixed(4)},${c.theo_vol_m3.toFixed(4)},${c.wet_vol_m3.toFixed(4)}`
  );
  triggerDownload([header, ...rows].join('\n'), `${slug}_CompGeom.csv`, 'text/csv;charset=utf-8');
}

export function exportParasiteCsv(variant: ModelVariantData, slug: string) {
  const header = 'Name,Swet_m2,FF,Re,Cf,Q,f_m2,CD0,Share_pct';
  const rows = variant.parasite_drag.components.map(
    (c) =>
      `"${c.name.replace(/"/g, '""')}",${c.s_wet_m2.toFixed(4)},${c.ff.toFixed(4)},${c.re.toFixed(0)},${c.cf.toFixed(6)},${c.q.toFixed(3)},${c.f_m2.toFixed(5)},${c.cd0.toFixed(6)},${c.pct_total.toFixed(2)}`
  );
  triggerDownload([header, ...rows].join('\n'), `${slug}_ParasiteBuildUp.csv`, 'text/csv;charset=utf-8');
}

export function exportPolarCsv(variant: ModelVariantData, slug: string) {
  const header = 'AoA_deg,Mach,CL_tot,CD_o,CD_i,CD_tot,L_over_D,CL_w,CD_w,LOD_w,e,CM_y';
  const rows = variant.polar_m080.map(
    (p) =>
      `${p.aoa_deg.toFixed(2)},${p.mach.toFixed(3)},${p.cl_tot.toFixed(5)},${p.cd_o.toFixed(5)},${p.cd_i.toFixed(5)},${p.cd_tot.toFixed(5)},${p.l_over_d.toFixed(3)},${p.cl_w.toFixed(5)},${p.cd_w.toFixed(5)},${p.lod_w.toFixed(3)},${p.e.toFixed(4)},${p.cm_y.toFixed(5)}`
  );
  triggerDownload([header, ...rows].join('\n'), `${slug}_Polar.csv`, 'text/csv;charset=utf-8');
}

export interface WorkspaceBundleV1 {
  schema: 'openvsp_studio_workspace_v1';
  exportedAt: string;
  rulePackId: string;
  flightConditionId: string;
  uploads: Array<{
    id: string;
    name: string;
    fileName: string;
    rawXml: string;
    sizeBytes: number;
    uploadedAt: string;
    sidecars: unknown;
  }>;
}

export function exportWorkspaceBundle(bundle: WorkspaceBundleV1) {
  triggerDownload(
    JSON.stringify(bundle, null, 2),
    `openvsp_workspace_${new Date().toISOString().slice(0, 10)}.json`,
    'application/json'
  );
}

export function parseWorkspaceBundle(jsonText: string): WorkspaceBundleV1 {
  const obj = JSON.parse(jsonText) as Partial<WorkspaceBundleV1>;
  if (obj.schema !== 'openvsp_studio_workspace_v1' || !Array.isArray(obj.uploads)) {
    throw new Error('File is not a valid OpenVSP Studio workspace bundle (.json).');
  }
  return obj as WorkspaceBundleV1;
}
