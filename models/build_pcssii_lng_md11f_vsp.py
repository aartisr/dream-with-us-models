#!/usr/bin/env python3
"""Thin wrapper for PCSSII-LNG McDonnell Douglas MD-11F (config-driven via dwu_models)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _vsp_wrapper import run_wrapper

if __name__ == "__main__":
    raise SystemExit(run_wrapper("md-11f", "lng", "models/PCSSII-LNG_MD-11F.vsp3"))
