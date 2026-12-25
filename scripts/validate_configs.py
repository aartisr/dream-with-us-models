#!/usr/bin/env python3
"""Validate all airframe configs & CSV geometry tables before OpenVSP builds."""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ERRORS = []

def check(cond, msg):
    if not cond:
        ERRORS.append(msg)

for spec_path in sorted((ROOT / 'config').glob('*/spec.json')):
    spec = json.loads(spec_path.read_text())
    aid = spec['id']
    dims = spec['published_macro_dims']
    span_lim = dims.get('wingspan_adg_iv_limit_m', 52.12)
    span = dims.get('wingspan_clean_m') or dims.get('wingspan_with_winglets_m')
    if span is not None:
        check(span < span_lim, f"{aid}: span {span} m >= ADG IV limit {span_lim} m")
    if 'tail_height_m' in dims:
        check(dims['tail_height_m'] < 18.29, f"{aid}: tail {dims['tail_height_m']} m >= ADG IV 18.29 m (60 ft)")

    for key in ('baseline_vsp3', 'lng_vsp3', 'baseline_script', 'lng_script'):
        check((ROOT / spec[key]).exists(), f"{aid}: missing {spec[key]}")

    fuse_csv = spec_path.parent / 'fuselage_xsec.csv'
    if fuse_csv.exists():
        rows = list(csv.DictReader(fuse_csv.open()))
        xs = [float(r['x_loc_m']) for r in rows]
        check(xs == sorted(xs) and len(xs) == len(set(xs)), f"{aid}: fuselage x_loc_m not strictly increasing")
        for r in rows:
            check(float(r['full_width_m']) > 0 and float(r['full_height_m']) > 0, f"{aid}: non-positive dims at {r['station_id']}")

    fair_csv = spec_path.parent / 'fairing_xsec.csv'
    if fair_csv.exists():
        rows = list(csv.DictReader(fair_csv.open()))
        xs = [float(r['x_loc_m']) for r in rows]
        check(xs == sorted(xs) and len(xs) == len(set(xs)), f"{aid}: fairing x_loc_m not strictly increasing")
        for r in rows:
            h_above = float(r['height_above_crown_m'])
            h_full = float(r['full_super_height_m'])
            check(abs(h_full - 2.0 * h_above) < 1e-3, f"{aid}: fairing {r['station_id']} full_super_height_m ({h_full}) != 2 * height_above_crown_m ({2*h_above})")

if ERRORS:
    print("VALIDATION FAILED:")
    for e in ERRORS:
        print("  -", e)
    sys.exit(1)

print("VALIDATION PASSED: all airframe specs, ADG IV bounds, paths & XSec CSVs verified.")
