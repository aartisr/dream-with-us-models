# dream-with-us-models

Parametric **OpenVSP 3.57.1** geometry, `CompGeom`, `ParasiteBuildUp`, and `VSPAERO` (Mach 0.80) model-generation repository and interactive **Aero Explorer** web app for the **PCSSII-LNG** widebody cryogenic cargo trade study (companion to [`aartisr/dream-with-us`](https://github.com/aartisr/dream-with-us)).

> **Provenance note:** All six `.vsp3` files are **project-built parametric conceptual models** sized to published outer-mold-line specifications (Boeing, Airbus, MD-11F airport planning manuals & FAA AC 150/5300-13B). They are **not** official OEM CAD files.

## Included Airframes (6 Archived OpenVSP 3.57.1 Models)

| Airframe | Clean Baseline | LNG Concept | Tank Arrangement | `CompGeom` $S_{wet}$ (Clean → LNG) | `VSPAERO` M 0.80 $L/D_w$ (2°) |
| --- | --- | --- | --- | --- | --- |
| **Boeing 767-300F** | `Boeing_767-300_Baseline.vsp3` | `PCSSII-LNG_ADG_IV.vsp3` | Dorsal conformal spine | 1,510.48 → 1,601.15 m² | 21.00 → 20.73 |
| **Airbus A300F4-600R** | `Airbus_A300-600F_Baseline.vsp3` | `PCSSII-LNG_A300-600F.vsp3` | Dorsal conformal spine | 1,480.53 → 1,568.39 m² | 20.37 → 20.08 |
| **MD-11F Trijet** | `McDonnell_Douglas_MD-11F_Baseline.vsp3` | `PCSSII-LNG_MD-11F.vsp3` | Twin internal aft cylinders | 1,874.39 → 1,879.37 m² | 19.75 → 19.74 |

## Starting the Web App (Aero Explorer)

The repository includes a React + TypeScript + Vite **Aero Explorer** (`src/`) that reads `dist/aero_bundle.json` to compare Clean vs. LNG configurations (Mach 0.80 polar curves, `CompGeom` wetted area/volume tables, `ParasiteBuildUp` drag breakdowns, ADG IV macro limits, and one-click JSON export).

### Prerequisites

- **Node.js 20.19+ or 22.12+** and `npm` (`nvm install && nvm use` uses the version in `.nvmrc`)
- **Python 3.11+** (only needed if regenerating `dist/aero_bundle.json` or running model/config validation)

### Run Locally

Frontend dependencies are locked to public npm tarballs so deployment builds do not need access to a private registry. For local development, you can use your private registry through a user-level npm configuration or a local `.npmrc`; the latter is ignored by Git and Vercel CLI. Keep registry credentials outside this repository.

```bash
# 1. Select the supported Node version (when using nvm)
nvm install
nvm use

# 2. Install frontend dependencies
npm ci

# 3. (Optional) Ensure dist/aero_bundle.json is freshly exported from config/ and models/
make export

# 4. Start the Vite development server on http://localhost:3000
npm run dev
```

### Other Frontend Commands

```bash
# Type-check with TypeScript
npm run lint

# Build production bundle into dist/ (copies src/data/aero_bundle.json and .vsp3 models)
npm run build

# Serve the production build locally
npm run preview
```

### Deploy on Vercel

Import this repository as a Vite project. The committed `vercel.json` runs `npm ci` and `npm run build`, serves `dist/`, and rewrites client routes such as `/viewer` and `/guide` to `index.html`. The build copies the data bundle and `.vsp3` models into `dist/`.

Vercel uses Node.js 22 from `package.json`. No private npm registry setting or npm token is needed for this project. If an existing Vercel project has an `NPM_RC` setting that points to a private registry, remove that project setting before deploying.

## Geometry & OpenVSP Pipeline

```bash
# 1. Validate configs, verify script sync, export dist/aero_bundle.json, and run tests (Python 3 only)
make all

# 2. Validate with warnings promoted to errors or emit machine-readable JSON
python3 scripts/validate_configs.py --strict
python3 scripts/validate_configs.py --json

# 3. Regenerate .vspscript builders after editing config/ (or verify no drift with --check)
make sync-scripts
make check-sync

# 4. Build a specific airframe/variant from config/
python3 scripts/build_model.py --airframe 767-300f --variant lng --backend vspscript

# 5. Rebuild all .vsp3 models once OpenVSP 3.57.1 vspscript is on PATH
make install-hint
make run-vsp
```

**Using Docker (recommended for reproducible Linux OpenVSP builds):**

```bash
docker build --build-arg OPENVSP_URL="<ubuntu-24.04-deb-or-zip-url>" -t dwu-openvsp .
docker run --rm -v "$PWD:/workspace" dwu-openvsp make run-vsp
```

## Repository Layout

- **`config/`**: Declarative single source of truth (`spec.json` + `fuselage_xsec.csv` + `fairing_xsec.csv`, see [`config/schema.md`](config/schema.md)). Defines shared baseline geometry, per-variant overrides, ADG IV macro bounds, and VSPAERO reference parameters.
- **`dwu_models/`**: Modular, config-driven Python package implementing Repository (`config_loader.py`), Specification Rule-Chain (`validators.py`), Topological Builder + Backend Adapters (`builders/`), Resilient Parsers (`parsers/`), and Atomic Bundle Exporter (`exporter.py`).
- **`models/`**: Archived OpenVSP 3.57.1 `.vsp3` models, generated `.vspscript` builders, thin `*_vsp.py` wrappers (`_vsp_wrapper.py`), `*_CompGeom.csv/.txt`, `*_ParasiteBuildUp.csv`, `*.polar`, `*.vspaero`, and `PCSSII-LNG_ADG_IV_Reference.obj`.
- **`scripts/`**:
  - `validate_configs.py` — Runs ADG IV bounds, station monotonicity, fairing consistency, wing continuity, pod clearance, and artifact path rules (`--strict`, `--json`).
  - `sync_scripts.py` — Regenerates (or `--check`s) all `models/build_*.vspscript` files directly from `config/`.
  - `build_model.py` — Generic CLI to build any airframe/variant (`--airframe`, `--variant`, or `--all`) using `--backend python|vspscript` (`--run-vspaero` supported for Python backend).
  - `export_aero_bundle.py` — Dynamically exports all configured airframes/variants into **`dist/aero_bundle.json`**.
  - `run_all.sh` — Syncs scripts, rebuilds all configured `.vsp3` models with `vspscript`, and regenerates `dist/aero_bundle.json`.
  - `install_openvsp.sh` — Local macOS / Ubuntu Linux setup helper for OpenVSP 3.57.1.
- **`tests/`**: Python `unittest` suite covering config loading, validation rules, builders, parsers, and atomic bundle export.
- **`src/`**: Modular React 19 + TypeScript + Tailwind CSS v4 Aero Explorer reading `dist/aero_bundle.json`.
- **`dist/aero_bundle.json`**: Ready-to-ingest consolidated JSON bundle (`schema_version: 1`) for the Aero Explorer and external consumers.

## Documentation

- [`docs/single-source-of-truth.md`](docs/single-source-of-truth.md) — Complete parameter lineage, line-by-line OpenVSP assembly, separate Baseline & LNG sections, assumptions, randomization audit, and source citations.
- [`docs/architecture.md`](docs/architecture.md) — System context, Python & React module boundaries, design patterns, pipeline flow, and CI/resilience guarantees.
- [`docs/components.md`](docs/components.md) — Parametric aircraft component trees, parameter tables, Baseline-to-LNG deltas, `config/` ER schema, and Web Aero Explorer UI component hierarchy.
- [`config/schema.md`](config/schema.md) — Complete declarative `spec.json` and CSV contract.
