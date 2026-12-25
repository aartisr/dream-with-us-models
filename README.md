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

- **`config/`**: Declarative single source of truth (`spec.json` + `fuselage_xsec.csv` + `fairing_xsec.csv`, see [`config/schema.md`](config/schema.md)). Defines shared baseline geometry, per-variant overrides, ADG IV macro bounds, and VSPAERO reference parameters.
- **`dwu_models/`**: Modular, config-driven Python package implementing Repository (`config_loader.py`), Specification Rule-Chain (`validators.py`), Topological Builder + Backend Adapters (`builders/`), Resilient Parsers (`parsers/`), and Atomic Bundle Exporter (`exporter.py`).
- **`models/`**: Verbatim OpenVSP 3.57.1 `.vsp3` models, generated `.vspscript` builders, thin `*_vsp.py` wrappers, `*_CompGeom.csv/.txt`, `*_ParasiteBuildUp.csv`, `*.polar`, `*.vspaero`, and `APEX-LNG_ADG_IV_Reference.obj`.
- **`scripts/`**:
  - `validate_configs.py` — Runs ADG IV bounds, station monotonicity, fairing height, wing continuity, pod clearance, and artifact path rules (`--strict`, `--json`).
  - `sync_scripts.py` — Regenerates (or `--check`s) all `models/build_*.vspscript` files directly from `config/`.
  - `build_model.py` — Generic CLI to build any airframe/variant (`--airframe`, `--variant`, or `--all`) using `--backend python|vspscript`.
  - `export_aero_bundle.py` — Dynamically exports all configured airframes/variants into **`dist/aero_bundle.json`**.
  - `run_all.sh` — Syncs scripts, rebuilds all configured `.vsp3` models with `vspscript`, and regenerates `dist/aero_bundle.json`.
  - `install_openvsp.sh` — Local macOS / Ubuntu Linux setup helper for OpenVSP 3.57.1.
- **`tests/`**: Python `unittest` suite covering config loading, validation rules, builders, parsers, and atomic bundle export.
- **`src/`**: Modular React + TypeScript explorer for `dist/aero_bundle.json`.
- **`dist/aero_bundle.json`**: Ready-to-ingest consolidated JSON bundle for the `dream-with-us` web app and Engineering Notebook.

## Quick Start & Local OpenVSP Installation

```bash
# 1. Validate configs, verify script sync, export dist/aero_bundle.json, and run tests (Python 3 only)
make all

# 2. Regenerate .vspscript builders after editing config/
make sync-scripts

# 3. Build a specific airframe/variant from config/
python3 scripts/build_model.py --airframe 767-300f --variant lng --backend vspscript

# 4. Rebuild all .vsp3 models once OpenVSP 3.57.1 vspscript is on PATH
make install-hint
make run-vsp
```

**Using Docker (recommended for reproducible Linux OpenVSP builds):**

```bash
docker build --build-arg OPENVSP_URL="<ubuntu-24.04-deb-or-zip-url>" -t dwu-openvsp .
docker run --rm -v "$PWD:/workspace" dwu-openvsp make run-vsp
```

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — System context, design patterns, pipeline flow, and error-handling guarantees.
- [`docs/components.md`](docs/components.md) — Component trees, parameter tables, and Baseline-to-LNG deltas.
- [`config/schema.md`](config/schema.md) — Complete declarative `spec.json` and CSV contract.
