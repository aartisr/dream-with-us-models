#!/usr/bin/env bash
set -euo pipefail

if command -v vspscript >/dev/null 2>&1; then
  echo "Running OpenVSP AngelScript CLI (vspscript)..."
  vspscript -script models/build_pcssii_lng.vspscript
elif python3 -c "import openvsp" >/dev/null 2>&1; then
  echo "Running OpenVSP Python API builder..."
  python3 models/build_pcssii_lng_vsp.py "$@"
else
  echo "OpenVSP ('vspscript' or Python 'openvsp') is not installed on this machine."
  echo "Install OpenVSP 3.x from https://openvsp.org/download.php and then run:"
  echo "  vspscript -script models/build_pcssii_lng.vspscript"
  echo "Or open models/PCSSII-LNG_ADG_IV_Reference.obj directly via File -> Import -> Wavefront (.obj)."
  exit 1
fi
