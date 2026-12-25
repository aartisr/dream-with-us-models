#!/usr/bin/env python3
"""
Validate all airframe specifications, CSV station tables, ADG IV limits,
chord continuity, pod clearances, and declared artifact paths.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import DwuModelsError
from dwu_models.validators import ConfigValidator


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate dwu-models config/ specs.")
    parser.add_argument("--strict", action="store_true", help="Treat warnings as errors.")
    parser.add_argument("--json", action="store_true", help="Emit validation report as JSON.")
    args = parser.parse_args(argv)

    try:
        specs = ConfigLoader(ROOT).load_all()
        report = ConfigValidator(ROOT).validate(specs)
    except DwuModelsError as exc:
        if args.json:
            print(json.dumps({"passed": False, "fatal_error": str(exc)}, indent=2))
        else:
            print(f"VALIDATION FATAL ERROR: {exc}", file=sys.stderr)
        return 1

    failed = (not report.passed) or (args.strict and len(report.warnings) > 0)

    if args.json:
        payload = {
            "passed": not failed,
            "airframes_checked": list(specs.keys()),
            "errors": [
                {
                    "rule_id": i.rule_id,
                    "airframe_id": i.airframe_id,
                    "variant_id": i.variant_id,
                    "message": i.message,
                }
                for i in report.errors
            ],
            "warnings": [
                {
                    "rule_id": i.rule_id,
                    "airframe_id": i.airframe_id,
                    "variant_id": i.variant_id,
                    "message": i.message,
                }
                for i in report.warnings
            ],
        }
        print(json.dumps(payload, indent=2))
    else:
        for warn in report.warnings:
            loc = f"{warn.airframe_id}/{warn.variant_id}" if warn.variant_id else warn.airframe_id
            print(f"WARNING [{warn.rule_id}] {loc}: {warn.message}")
        if report.errors:
            print("VALIDATION FAILED:")
            for err in report.errors:
                loc = f"{err.airframe_id}/{err.variant_id}" if err.variant_id else err.airframe_id
                print(f"  - [{err.rule_id}] {loc}: {err.message}")
        else:
            print(
                f"VALIDATION PASSED: verified {len(specs)} airframe(s) "
                f"({sum(len(s.variants) for s in specs.values())} variants), "
                f"{len(report.warnings)} warning(s)."
            )

    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
