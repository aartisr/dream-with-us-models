#!/usr/bin/env python3
"""Thin wrapper for Baseline Airbus A300-600F (config-driven via dwu_models)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _vsp_wrapper import run_wrapper

if __name__ == "__main__":
    raise SystemExit(run_wrapper("a300-600f", "clean", "models/Airbus_A300-600F_Baseline.vsp3"))
