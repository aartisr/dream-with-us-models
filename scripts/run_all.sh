#!/usr/bin/env bash
set -euo pipefail

if ! command -v vspscript >/dev/null 2>&1; then
  echo "ERROR: vspscript not found on PATH. Run ./scripts/install_openvsp.sh or use Docker."
  exit 1
fi

python3 scripts/sync_scripts.py

mapfile -t SCRIPTS < <(python3 -c "
from pathlib import Path
from dwu_models.config_loader import ConfigLoader
root = Path('.').resolve()
for spec in ConfigLoader(root).load_all().values():
    for v in spec.variants.values():
        print(v.vspscript_path.relative_to(root).as_posix())
")

for s in "${SCRIPTS[@]}"; do
  echo ">>> Running vspscript -script $s"
  vspscript -script "$s"
done

python3 scripts/export_aero_bundle.py
echo "Done. All ${#SCRIPTS[@]} models rebuilt and dist/aero_bundle.json exported."
