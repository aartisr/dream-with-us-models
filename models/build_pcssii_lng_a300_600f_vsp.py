#!/usr/bin/env python3
"""Thin wrapper for PCSSII-LNG Airbus A300-600F (config-driven via dwu_models)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _vsp_wrapper import run_wrapper

if __name__ == "__main__":
    raise SystemExit(run_wrapper("a300-600f", "lng", "models/PCSSII-LNG_A300-600F.vsp3"))
