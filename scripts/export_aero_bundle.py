#!/usr/bin/env python3
"""Parse archived OpenVSP 3.57.1 CompGeom, ParasiteBuildUp & VSPAERO .polar files into dist/aero_bundle.json."""
import csv
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / 'models'

MODEL_MAP = {
    '767-300f': {'clean': 'Boeing_767-300_Baseline', 'lng': 'APEX-LNG_ADG_IV'},
    'a300-600f': {'clean': 'Airbus_A300-600F_Baseline', 'lng': 'APEX-LNG_A300-600F'},
    'md-11f': {'clean': 'McDonnell_Douglas_MD-11F_Baseline', 'lng': 'APEX-LNG_MD-11F'},
}

def parse_compgeom(prefix):
    path = MODELS / f'{prefix}_CompGeom.csv'
    totals = {}
    comps = []
    with path.open(newline='') as f:
        for row in csv.reader(f):
            if not row or row[0].strip() in ('Name', 'Tag_Name'):
                if row and row[0].strip() == 'Tag_Name':
                    break
                continue
            name = row[0].strip()
            vals = [float(x) for x in row[1:5]]
            entry = {'name': name, 'theo_area_m2': vals[0], 'wet_area_m2': vals[1], 'theo_vol_m3': vals[2], 'wet_vol_m3': vals[3]}
            if name == 'Totals':
                totals = entry
            else:
                comps.append(entry)
    return {'totals': totals, 'components': comps}

def parse_parasite(prefix):
    path = MODELS / f'{prefix}_ParasiteBuildUp.csv'
    lines = [ln.strip() for ln in path.read_text().splitlines() if ln.strip()]
    cond = {}
    comps = []
    totals = {}
    for i, ln in enumerate(lines):
        if ln.startswith('Mach,'):
            vals = [float(x) for x in lines[i + 1].split(',')]
            cond = {'mach': vals[0], 'altitude_m': vals[1], 'vinf_m_s': vals[2], 's_ref_m2': vals[3]}
        elif ln.startswith('Component Name,'):
            for row_ln in lines[i + 1:]:
                parts = [p.strip() for p in row_ln.split(',')]
                if parts[0].startswith('Excrescences'):
                    continue
                if any(x.startswith('Totals:') for x in parts):
                    non_empty = [x for x in parts if x]
                    totals = {'f_m2': float(non_empty[1]), 'cd0_form': float(non_empty[2])}
                    break
                if parts[0].startswith('Geometry Sub-Total') or parts[0].startswith('Excrescence Sub-Total'):
                    continue
                if len(parts) >= 13 and parts[1]:
                    comps.append({
                        'name': parts[0],
                        's_wet_m2': float(parts[1]),
                        'ff': float(parts[4]),
                        're': float(parts[6]),
                        'cf': float(parts[8]),
                        'q': float(parts[9]),
                        'f_m2': float(parts[10]),
                        'cd0': float(parts[11]),
                        'pct_total': float(parts[12]),
                    })
    return {'conditions': cond, 'totals': totals, 'components': comps}

def parse_polar(prefix):
    path = MODELS / f'{prefix}.polar'
    header = None
    pts = []
    for ln in path.read_text().splitlines():
        toks = ln.split()
        if not toks:
            continue
        if toks[0] == 'Beta' and 'Mach' in toks and 'AoA' in toks:
            header = toks
            continue
        if header and len(toks) == len(header):
            d = dict(zip(header, [float(t) for t in toks]))
            pts.append({
                'aoa_deg': d['AoA'],
                'mach': d['Mach'],
                'cl_tot': d['CLtot'],
                'cd_o': d['CDo'],
                'cd_i': d['CDi'],
                'cd_tot': d['CDtot'],
                'l_over_d': d['L/D'],
                'cl_w': d['CLwtot'],
                'cd_w': d['CDwtot'],
                'lod_w': d['LoDw'],
                'e': d['E'],
                'cm_y': d['CMytot'],
            })
    return pts

bundle = {
    'schema_version': 1,
    'generated_at': datetime.now(timezone.utc).isoformat(),
    'openvsp_version': '3.57.1',
    'notes': 'Parsed verbatim from models/*_CompGeom.csv, *_ParasiteBuildUp.csv, and *.polar (Mach 0.80 thin-surface VLM). Potential VLM omits transonic wave drag & fairing interference Q>1.',
    'airframes': {},
}

for aid, prefixes in MODEL_MAP.items():
    spec = json.loads((ROOT / f'config/{aid}/spec.json').read_text())
    bundle['airframes'][aid] = {
        'name': spec['name'],
        'tank_architecture': spec['tank_architecture'],
        'published_macro_dims': spec['published_macro_dims'],
        'clean': {
            'prefix': prefixes['clean'],
            'comp_geom': parse_compgeom(prefixes['clean']),
            'parasite_drag': parse_parasite(prefixes['clean']),
            'polar_m080': parse_polar(prefixes['clean']),
        },
        'lng': {
            'prefix': prefixes['lng'],
            'comp_geom': parse_compgeom(prefixes['lng']),
            'parasite_drag': parse_parasite(prefixes['lng']),
            'polar_m080': parse_polar(prefixes['lng']),
        },
    }

out = ROOT / 'dist/aero_bundle.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(bundle, indent=2) + '\n')
print(f"Exported {out} ({out.stat().st_size / 1024:.1f} KB)")
for aid, af in bundle['airframes'].items():
    c = af['clean']['comp_geom']['totals']['wet_area_m2']
    l = af['lng']['comp_geom']['totals']['wet_area_m2']
    fc = af['clean']['parasite_drag']['totals']['f_m2']
    fl = af['lng']['parasite_drag']['totals']['f_m2']
    lod2_c = next(p['lod_w'] for p in af['clean']['polar_m080'] if abs(p['aoa_deg'] - 2.0) < 1e-3)
    lod2_l = next(p['lod_w'] for p in af['lng']['polar_m080'] if abs(p['aoa_deg'] - 2.0) < 1e-3)
    print(f"  {aid:10s} | Swet {c:7.2f} -> {l:7.2f} m2 | f {fc:.3f} -> {fl:.3f} m2 | LoDw@2deg {lod2_c:.2f} -> {lod2_l:.2f}")
