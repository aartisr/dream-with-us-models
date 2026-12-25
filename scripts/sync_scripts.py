#!/usr/bin/env python3
"""
Generate or verify synchronization of all `models/build_*.vspscript` files
directly from `config/*/spec.json`.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dwu_models.builders import AircraftModelBuilder, AngelScriptEmitterBackend
from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import DwuModelsError


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Sync or check models/build_*.vspscript against config/."
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify all .vspscript files match config/ without modifying disk.",
    )
    args = parser.parse_args(argv)

    try:
        specs = ConfigLoader(ROOT).load_all()
        drifted: list[str] = []
        synced_count = 0

        for spec in specs.values():
            for variant_id, variant in spec.variants.items():
                emitter = AngelScriptEmitterBackend()
                builder = AircraftModelBuilder(emitter, root=ROOT)
                builder.build_variant(spec, variant)
                expected = emitter.render()
                target = variant.vspscript_path

                if args.check:
                    if not target.exists() or target.read_text(encoding="utf-8") != expected:
                        drifted.append(str(target.relative_to(ROOT)))
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_text(expected, encoding="utf-8")
                    print(f"Synced {target.relative_to(ROOT)} ({spec.airframe_id}/{variant_id})")
                    synced_count += 1

        if args.check:
            if drifted:
                print("SCRIPT SYNC CHECK FAILED (out of sync with config/):")
                for path in drifted:
                    print(f"  - {path}")
                return 1
            print("SCRIPT SYNC CHECK PASSED: all .vspscript files match config/.")
        else:
            print(f"Synced {synced_count} .vspscript builder(s) from config/.")
    except DwuModelsError as exc:
        print(f"SYNC ERROR: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
