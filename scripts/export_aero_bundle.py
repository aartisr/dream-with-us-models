#!/usr/bin/env python3
"""
Export consolidated OpenVSP 3.57.1 CompGeom, ParasiteBuildUp, and VSPAERO
Mach 0.80 polar results into `dist/aero_bundle.json`.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dwu_models.errors import DwuModelsError
from dwu_models.exporter import AeroBundleExporter


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export consolidated dist/aero_bundle.json.")
    parser.add_argument(
        "--out",
        default=None,
        help="Output JSON path (default: dist/aero_bundle.json, mirrored to src/data/aero_bundle.json).",
    )
    args = parser.parse_args(argv)

    exporter = AeroBundleExporter(ROOT)
    try:
        out_path, bundle = exporter.export(args.out)
    except DwuModelsError as exc:
        print(f"EXPORT FAILED: {exc}", file=sys.stderr)
        return 1

    print(f"Exported {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")
    for aid, af in bundle["airframes"].items():
        clean = af.get("clean")
        lng = af.get("lng")
        if clean and lng:
            swet_c = clean["comp_geom"]["totals"]["wet_area_m2"]
            swet_l = lng["comp_geom"]["totals"]["wet_area_m2"]
            fc = clean["parasite_drag"]["totals"]["f_m2"]
            fl = lng["parasite_drag"]["totals"]["f_m2"]
            lod2_c = next(
                (p["lod_w"] for p in clean["polar_m080"] if abs(p["aoa_deg"] - 2.0) < 1e-3),
                0.0,
            )
            lod2_l = next(
                (p["lod_w"] for p in lng["polar_m080"] if abs(p["aoa_deg"] - 2.0) < 1e-3),
                0.0,
            )
            print(
                f"  {aid:10s} | Swet {swet_c:7.2f} -> {swet_l:7.2f} m2 | "
                f"f {fc:.3f} -> {fl:.3f} m2 | LoDw@2deg {lod2_c:.2f} -> {lod2_l:.2f}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
