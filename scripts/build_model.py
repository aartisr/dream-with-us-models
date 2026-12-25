#!/usr/bin/env python3
"""
Generic CLI to build any configured airframe & variant directly from `config/`.

Supports two backends:
  - `python`: Builds via the `openvsp` Python API (`--run-vspaero` supported).
  - `vspscript`: Generates deterministic AngelScript `.vspscript` from `config/`.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dwu_models.builders import (
    AircraftModelBuilder,
    AngelScriptEmitterBackend,
    OpenVSPPythonBackend,
)
from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import DwuModelsError


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build OpenVSP models generically from config/*/spec.json."
    )
    parser.add_argument("--airframe", help="Airframe ID under config/ (e.g. 767-300f).")
    parser.add_argument("--variant", help="Variant ID (e.g. clean, lng).")
    parser.add_argument("--all", action="store_true", help="Build all configured airframes & variants.")
    parser.add_argument(
        "--backend",
        choices=("python", "vspscript"),
        default="python",
        help="Execution backend (default: python).",
    )
    parser.add_argument(
        "--run-vspaero",
        action="store_true",
        help="Run VSPAERO sweep after geometry build (python backend only).",
    )
    args = parser.parse_args(argv)

    if not args.all and (not args.airframe or not args.variant):
        parser.error("Specify either --all or both --airframe and --variant.")

    try:
        loader = ConfigLoader(ROOT)
        specs = loader.load_all()
        targets = (
            [(aid, vid) for aid, spec in specs.items() for vid in spec.variants]
            if args.all
            else [(args.airframe, args.variant)]
        )

        for aid, vid in targets:
            spec = specs.get(aid)
            if spec is None:
                raise DwuModelsError(f"Unknown airframe {aid!r}")
            if args.backend == "python":
                backend = OpenVSPPythonBackend()
                builder = AircraftModelBuilder(backend, root=ROOT)
                builder.build(spec, vid, run_vspaero=args.run_vspaero)
            else:
                emitter = AngelScriptEmitterBackend()
                builder = AircraftModelBuilder(emitter, root=ROOT)
                builder.build(spec, vid)
                out_script = spec.variants[vid].vspscript_path
                out_script.parent.mkdir(parents=True, exist_ok=True)
                out_script.write_text(emitter.render(), encoding="utf-8")
                print(f"Generated {out_script.relative_to(ROOT)}")
    except DwuModelsError as exc:
        print(f"BUILD ERROR: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
