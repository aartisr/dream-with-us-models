"""Shared CLI runner for legacy `models/build_*_vsp.py` entrypoints."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dwu_models.builders import AircraftModelBuilder, OpenVSPPythonBackend
from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import DwuModelsError


def run_wrapper(airframe_id: str, variant_id: str, default_out: str) -> int:
    parser = argparse.ArgumentParser(
        description=f"Build {airframe_id}/{variant_id} via config-driven OpenVSP Python API."
    )
    parser.add_argument("--out", default=default_out, help="Output .vsp3 path.")
    parser.add_argument("--run-vspaero", action="store_true", help="Execute VSPAERO sweep.")
    args = parser.parse_args()

    try:
        spec = ConfigLoader(ROOT).load_by_id(airframe_id)
        variant = spec.variants[variant_id]
        if Path(args.out).resolve() != variant.vsp3_path.resolve():
            from dataclasses import replace

            variant = replace(variant, vsp3_path=Path(args.out))
        builder = AircraftModelBuilder(OpenVSPPythonBackend(), root=ROOT)
        builder.build_variant(spec, variant, run_vspaero=args.run_vspaero)
    except DwuModelsError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0
