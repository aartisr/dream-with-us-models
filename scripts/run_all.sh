#!/usr/bin/env bash
set -euo pipefail

vsp_script_bin="${OPENVSP_VSPSCRIPT:-}"
if [[ -z "$vsp_script_bin" ]]; then
  if command -v vspscript >/dev/null 2>&1; then
    vsp_script_bin="$(command -v vspscript)"
  elif [[ -x /Applications/OpenVSP/vspscript ]]; then
    vsp_script_bin=/Applications/OpenVSP/vspscript
  fi
fi
if [[ -z "$vsp_script_bin" || ! -x "$vsp_script_bin" ]]; then
  echo "ERROR: OpenVSP vspscript not found. Set OPENVSP_VSPSCRIPT." >&2
  exit 1
fi

vsp_aero_bin="${OPENVSP_VSPAERO:-}"
if [[ -z "$vsp_aero_bin" ]] && command -v vspaero >/dev/null 2>&1; then
  vsp_aero_bin="$(command -v vspaero)"
fi
if [[ -z "$vsp_aero_bin" || ! -x "$vsp_aero_bin" ]]; then
  echo "ERROR: VSPAERO not found. Set OPENVSP_VSPAERO before rebuilding; a full rebuild must refresh the polars too." >&2
  exit 1
fi

python3 scripts/sync_scripts.py

count=0
while IFS= read -r script; do
  echo ">>> Building $script"
  "$vsp_script_bin" -script "$script"
  count=$((count + 1))
done < <(python3 -c "
from pathlib import Path
from dwu_models.config_loader import ConfigLoader
root = Path('.').resolve()
for spec in ConfigLoader(root).load_all().values():
    for v in spec.variants.values():
        print(v.vspscript_path.relative_to(root).as_posix())
")

echo ">>> Refreshing CompGeom and ParasiteDrag reports"
"$vsp_script_bin" -script models/export_openvsp_analyses.vspscript

echo ">>> Rebuilding lifting-surface VSPAERO polars"
OPENVSP_VSPSCRIPT="$vsp_script_bin" OPENVSP_VSPAERO="$vsp_aero_bin" VSPAERO_THREADS="${VSPAERO_THREADS:-1}" bash models/run_vspaero.sh

python3 scripts/export_aero_bundle.py
echo "Done. Rebuilt $count models and refreshed the aero bundle."
