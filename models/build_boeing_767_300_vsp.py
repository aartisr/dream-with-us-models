#!/usr/bin/env python3
"""Thin wrapper for Baseline Boeing 767-300F (config-driven via dwu_models)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _vsp_wrapper import run_wrapper

if __name__ == "__main__":
    raise SystemExit(run_wrapper("767-300f", "clean", "models/Boeing_767-300_Baseline.vsp3"))
