#!/usr/bin/env bash
set -euo pipefail

if [[ ! -f models/PCSSII-LNG_ADG_IV.vsp3 ]]; then
  echo "Run this script from the repository root." >&2
  exit 1
fi

vsp_script_bin="${OPENVSP_VSPSCRIPT:-}"
vsp_aero_bin="${OPENVSP_VSPAERO:-}"
if [[ -z "$vsp_script_bin" ]]; then
  if command -v vspscript >/dev/null 2>&1; then
    vsp_script_bin="$(command -v vspscript)"
  elif [[ -x /Applications/OpenVSP/vspscript ]]; then
    vsp_script_bin=/Applications/OpenVSP/vspscript
  fi
fi
if [[ -z "$vsp_aero_bin" ]]; then
  if command -v vspaero >/dev/null 2>&1; then
    vsp_aero_bin="$(command -v vspaero)"
  elif [[ -x /Applications/OpenVSP/vspaero ]]; then
    vsp_aero_bin=/Applications/OpenVSP/vspaero
  fi
fi
if [[ ! -x "$vsp_script_bin" || ! -x "$vsp_aero_bin" ]]; then
  echo "Set OPENVSP_VSPSCRIPT and OPENVSP_VSPAERO to working OpenVSP executables." >&2
  exit 1
fi

work_dir="${VSPAERO_WORKDIR:-$(mktemp -d /tmp/pcssii-vspaero.XXXXXX)}"
mkdir -p "$work_dir"
threads="${VSPAERO_THREADS:-4}"

models=(
  Boeing_767-300_Baseline
  PCSSII-LNG_ADG_IV
  Airbus_A300-600F_Baseline
  PCSSII-LNG_A300-600F
  McDonnell_Douglas_MD-11F_Baseline
  PCSSII-LNG_MD-11F
)

for model in "${models[@]}"; do
  cp "models/$model.vsp3" "$work_dir/$model.vsp3"
  cp "models/$model.vspaero" "$work_dir/$model.vspaero"
  cat > "$work_dir/$model.vspscript" <<EOF
void main()
{
  ReadVSPFile( "$work_dir/$model.vsp3" );
  Update();
  array<string> geoms = FindGeoms();
  int lifting_count = 0;
  for ( uint i = 0; i < geoms.length(); ++i )
  {
    string name = GetGeomName( geoms[i] );
    bool lifting = name.find( "Main_Wing" ) != -1 ||
                   name.find( "Horizontal_Stabilizer" ) != -1 ||
                   name.find( "Vertical_Stabilizer" ) != -1;
    SetSetFlag( geoms[i], SET_FIRST_USER, lifting );
    if ( lifting ) { lifting_count++; }
  }
  Print( "Thin lifting geoms: " + lifting_count + ", body/nacelle/vessel geoms excluded: " + (int(geoms.length()) - lifting_count) + "\n" );
  SetAnalysisInputDefaults( "VSPAEROComputeGeometry" );
  array<int> thick(1); thick[0] = SET_NONE;
  array<int> thin(1); thin[0] = SET_FIRST_USER;
  SetIntAnalysisInput( "VSPAEROComputeGeometry", "GeomSet", thick );
  SetIntAnalysisInput( "VSPAEROComputeGeometry", "ThinGeomSet", thin );
  string result = ExecAnalysis( "VSPAEROComputeGeometry" );
  PrintResults( result );
  Print( "ERROR_COUNT=" + GetNumTotalErrors() + "\n" );
}
EOF
  echo "Generating lifting-surface VSPAERO geometry for $model"
  "$vsp_script_bin" -script "$work_dir/$model.vspscript" > "$work_dir/$model.geometry.log" 2>&1
  if ! grep -q 'ERROR_COUNT=0' "$work_dir/$model.geometry.log"; then
    echo "Geometry generation failed for $model; see $work_dir/$model.geometry.log" >&2
    exit 1
  fi
  echo "Solving seven-point polar for $model"
  "$vsp_aero_bin" -omp "$threads" "$work_dir/$model" > "$work_dir/$model.solver.log" 2>&1
  if [[ ! -s "$work_dir/$model.polar" ]]; then
    echo "No polar generated for $model; see $work_dir/$model.solver.log" >&2
    exit 1
  fi
  python3 - "$work_dir/$model.polar" <<'PY'
import math
import sys
from pathlib import Path

rows = Path(sys.argv[1]).read_text().splitlines()[3:]
angles = [float(row.split()[2]) for row in rows if row.strip()]
expected = [-2.0, 0.0, 2.0, 4.0, 6.0, 8.0, 10.0]
if angles != expected or any(not math.isfinite(float(value)) for row in rows for value in row.split()):
    raise SystemExit(f"Polar validation failed: angles={angles}")
PY
done

for model in "${models[@]}"; do
  cp "$work_dir/$model.polar" "models/$model.polar"
done
echo "Updated all six .polar files; geometry and solver logs: $work_dir"
