#!/usr/bin/env bash
set -euo pipefail

if ! command -v vspscript >/dev/null 2>&1; then
  echo "ERROR: vspscript not found on PATH. Run ./scripts/install_openvsp.sh or use Docker."
  exit 1
fi

SCRIPTS=(
  "models/build_boeing_767_300.vspscript"
  "models/build_apex_lng.vspscript"
  "models/build_airbus_a300_600f.vspscript"
  "models/build_apex_lng_a300_600f.vspscript"
  "models/build_mcdonnell_douglas_md11f.vspscript"
  "models/build_apex_lng_md11f.vspscript"
)

for s in "${SCRIPTS[@]}"; do
  echo ">>> Running vspscript -script $s"
  vspscript -script "$s"
done

python3 scripts/export_aero_bundle.py
echo "Done. All 6 models rebuilt and dist/aero_bundle.json exported."
