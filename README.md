# dream-with-us-models

Parametric **OpenVSP 3.57.1** geometry, `CompGeom`, `ParasiteBuildUp`, and `VSPAERO` (Mach 0.80) model-generation repository for the **APEX-LNG** widebody cryogenic cargo trade study (companion to [`aartisr/dream-with-us`](https://github.com/aartisr/dream-with-us)).

> **Provenance note:** All six `.vsp3` files are **project-built parametric conceptual models** sized to publicly published outer-mold-line specifications (Boeing, Airbus, MD-11F airport planning manuals & FAA AC 150/5300-13B). They are **not** official OEM CAD files.

## Included Airframes (6 Archived OpenVSP 3.57.1 Models)

| Airframe | Clean Baseline | LNG Concept | Tank Arrangement | `CompGeom` $S_{wet}$ (Clean → LNG) | `VSPAERO` M 0.80 $L/D_w$ (2°) |
| --- | --- | --- | --- | --- | --- |
| **Boeing 767-300F** | `Boeing_767-300_Baseline.vsp3` | `APEX-LNG_ADG_IV.vsp3` | Dorsal conformal spine | 1,510.48 → 1,601.15 m² | 21.00 → 20.73 |
| **Airbus A300F4-600R** | `Airbus_A300-600F_Baseline.vsp3` | `APEX-LNG_A300-600F.vsp3` | Dorsal conformal spine | 1,480.53 → 1,568.39 m² | 20.37 → 20.08 |
| **MD-11F Trijet** | `McDonnell_Douglas_MD-11F_Baseline.vsp3` | `APEX-LNG_MD-11F.vsp3` | Twin internal aft cylinders | 1,874.39 → 1,879.37 m² | 19.75 → 19.74 |

## Repository Layout

- **`config/`**: Single-source-of-truth JSON specs + **unambiguous** `fuselage_xsec.csv` and `fairing_xsec.csv` schemas (see [`config/schema.md`](config/schema.md); stores both `height_above_crown_m` and `full_super_height_m` to remove the legacy half-height ambiguity, plus `source_type` tags).
- **`models/`**: Verbatim OpenVSP 3.57.1 `.vsp3` models, `.vspscript` / Python builders, `*_CompGeom.csv/.txt`, `*_ParasiteBuildUp.csv`, `*.polar`, `*.vspaero`, `APEX-LNG_ADG_IV_Reference.obj`, and legacy `APEX-LNG_OpenVSP_XSec.csv`.
- **`scripts/`**:
  - `validate_configs.py` — Checks monotonic `x_loc_m`, ADG IV span/tail limits, fairing height consistency, and file paths.
  - `export_aero_bundle.py` — Parses all 6 archived `CompGeom`, `ParasiteBuildUp`, and Mach 0.80 `.polar` files into **`dist/aero_bundle.json`**.
  - `run_all.sh` — Rebuilds all 6 `.vsp3` models with `vspscript` and regenerates `dist/aero_bundle.json`.
  - `install_openvsp.sh` — Local macOS / Ubuntu Linux setup helper for OpenVSP 3.57.1.
- **`dist/aero_bundle.json`**: Ready-to-ingest consolidated JSON bundle for the `dream-with-us` web app and Engineering Notebook.

## Quick Start & Local OpenVSP Installation

```bash
# 1. Validate configs & regenerate dist/aero_bundle.json (Python 3 only — no OpenVSP required)
make all

# 2. Check / print instructions to install OpenVSP 3.57.1 locally (macOS or Ubuntu)
make install-hint

# 3. Rebuild all 6 .vsp3 models once vspscript is on PATH
make run-vsp
```

**Using Docker (recommended for reproducible Linux builds):**
```bash
# Grab the Ubuntu zip URL from https://openvsp.org/zips/current/linux/
docker build --build-arg OPENVSP_URL="<ubuntu-24.04-zip-url>" -t dwu-openvsp .
docker run --rm -v "$PWD:/workspace" dwu-openvsp make run-vsp
```

## Known Consistency Note (Flagged Transparently)
Inside `models/build_apex_lng.vspscript`, the 767 dorsal fairing is `28.6 m` long enclosing a `23.0 m × Ø 2.30 m` vessel (`92 mm` MLI), whereas downstream notebook/app prose currently describes a `27.6 m` spine with `58 mm` MLI. Reconcile before final design freeze.
