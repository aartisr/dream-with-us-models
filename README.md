# `dream-with-us-models` — PCSSII-LNG Widebody Cryogenic Aircraft Modeling & Interactive Aero Studio

> **In one sentence:** This repository turns declarative aircraft specifications into verified **OpenVSP 3.57.1** 3D models and Mach 0.80 aerodynamic simulations—and ships a browser-based **3D CAD Viewer & Trade-Study Explorer** so anyone can inspect how retrofitting widebody freighters for cryogenic **Liquefied Natural Gas (LNG)** changes geometry, drag, and cruise efficiency.

Companion modeling, physics, and visualization workspace for [`aartisr/dream-with-us`](https://github.com/aartisr/dream-with-us).

---

## Why This Exists (The Engineering Question in Plain English)

Transitioning long-haul air freight to **Liquefied Natural Gas (LNG)** demands bulky, super-insulated cryogenic tanks that hold significantly more volume per unit of energy than conventional Jet-A kerosene wing tanks. Put those tanks in the wrong place and you either sacrifice paying cargo space, exceed airport gate and taxiway clearance limits (**FAA Airport Design Group IV**: wingspan `< 52.12 m`, tail height `< 18.29 m`), or add prohibitive aerodynamic drag.

**`dream-with-us-models` answers that trade-off quantitatively** across three iconic widebody freighters—the **Boeing 767-300F**, **Airbus A300F4-600R**, and **McDonnell Douglas MD-11F**—by maintaining a **Clean Jet-A baseline** and a **PCSSII-LNG retrofit** for each airframe under identical OpenVSP 3.57.1 solver rules:

1. **Dorsal Conformal Spine (`767-300F`, `A300F4-600R`):** Mounts cryogenic vessels inside an aerodynamic dorsal fairing atop the upper crown, keeping the main cargo deck intact. The archived models show 5.82% and 5.93% wetted-area increases, while winglet changes improve lifting-surface VLM $L/D_w$ at 2°. Installed drag needs separate allowances.
2. **Twin Internal Aft Cylinders (`MD-11F`):** Houses twin cryogenic tanks internally in the aft fuselage, adding 0.27% external wetted area with nearly unchanged lifting-surface VLM $L/D_w$, at the cost of internal cargo volume.

> **Provenance & Scope Guardrail:** All six `.vsp3` files are **project-built parametric conceptual models** sized to published outer-mold-line specifications (Boeing, Airbus, and McDonnell Douglas airport planning manuals & FAA AC 150/5300-13B). They are **not** official OEM CAD files, and inviscid VLM + flat-plate skin-friction buildup sweeps do not replace wind-tunnel testing, transonic wave-drag CFD, or structural certification.

---

## The Six Verified Airframe Models

All six models were executed in **OpenVSP 3.57.1** (`CompGeom`, `ParasiteBuildUp`, and `VSPAERO` thin-surface VLM at **Mach 0.80**, $\alpha \in [-2^\circ, +10^\circ]$) with `NumTotalErrors = 0`:

| Airframe Class | Clean Baseline (`.vsp3`) | PCSSII-LNG Concept (`.vsp3`) | Cryo Tank Architecture | Wetted Area $S_{\text{wet}}$ (Clean → LNG) | Parasite Area $f$ (Clean → LNG) | Cruise $L/D_w$ @ M 0.80, $2^\circ$ |
| --- | --- | --- | --- | ---: | ---: | ---: |
| **Boeing 767-300F** *(Selected Baseline)* | `Boeing_767-300_Baseline.vsp3` | `PCSSII-LNG_ADG_IV.vsp3` | Dorsal conformal spine | `1,510.48 → 1,598.41 m²` *(+5.82%)* | `4.032 → 4.245 m²` *(+5.29%)* | `21.37 → 22.00` *(+2.95%)* |
| **Airbus A300F4-600R** | `Airbus_A300-600F_Baseline.vsp3` | `PCSSII-LNG_A300-600F.vsp3` | Dorsal conformal spine | `1,480.53 → 1,568.39 m²` *(+5.93%)* | `3.914 → 4.122 m²` *(+5.31%)* | `20.99 → 21.48` *(+2.36%)* |
| **MD-11F Trijet** | `McDonnell_Douglas_MD-11F_Baseline.vsp3` | `PCSSII-LNG_MD-11F.vsp3` | Twin internal aft cylinders | `1,874.39 → 1,879.37 m²` *(+0.27%)* | `4.857 → 4.861 m²` *(+0.08%)* | `21.71 → 21.71` *(0.00%)* |

---

## How Everything Connects (Architecture at a Glance)

Rather than hand-editing opaque binary CAD files or copying numbers into spreadsheets, this repository enforces a **Single Source of Truth** pipeline from declarative config to 3D web visualization:

```text
  config/<airframe>/spec.json + CSVs        ◄── Declarative geometry, variants & solver rules
          │
          ▼  (dwu_models/ + scripts/)
  validate_configs.py ──► sync_scripts.py ──► OpenVSP 3.57.1 (vspscript + vspaero)
                                                    │
                                                    ▼
                                          models/ (.vsp3, CompGeom, ParasiteBuildUp, .polar)
                                                    │
                                                    ▼  (export_aero_bundle.py)
                                          dist/aero_bundle.json + src/data/aero_bundle.json
                                                    │
          ┌─────────────────────────────────────────┴──────────────────────────────────────┐
          ▼                                         ▼                                      ▼
   Aero Explorer (`/`)                     3D VSP3 Viewer (`/viewer`)             Design Guide (`/guide`)
   Mach 0.80 polars & drag tables          Interactive Three.js `.vsp3` studio    Plain-English aero glossary
```

---

## Inside the Interactive Web App

Launching the frontend opens a three-route **React 19 + TypeScript + Three.js** workbench backed directly by the real `.vsp3` XML files and `aero_bundle.json`:

| Route | View | What You Can Do |
| --- | --- | --- |
| **`/`** | **Aero Explorer** | Compare Clean vs. PCSSII-LNG across all 3 widebodies with interactive Mach 0.80 polar curves ($\alpha = -2^\circ \text{ to } +10^\circ$), `CompGeom` wetted-area/volume tables, `ParasiteBuildUp` component drag breakdowns, ADG IV dimensional envelope checks, and one-click `aero_bundle.json` export. |
| **`/viewer`** | **3D VSP3 Viewer** | Inspect any of the six `.vsp3` models—or **drag & drop your own `.vsp3` file**—directly in Three.js. Toggle **Hardware** (sculpted turbofans, wing pylons, cockpit glass, and mounted cryogenic vessels derived from `.vsp3` dimensions) vs. **Raw CAD** geometry; switch between **Shaded**, **Cutaway** (x-ray shell revealing internal tanks), and **Wireframe**; jump to **Iso / Top / Side / Nose / Cryo Tank** camera presets; slide **Explode** to separate assemblies; and click any component to inspect its exact `CompGeom` and `ParasiteBuildUp` metrics. |
| **`/guide`** | **Engineering Guide** | Read plain-English explanations, formulas, and everyday analogies for every aerodynamic and geometric metric ($L/D_w$, $S_{\text{wet}}$, flat-plate drag area $f$, $C_{D,0}$, Oswald efficiency $e$, ADG IV bounds) tied live to the selected airframe. |

---

## Quick Start (Run the Web App in 60 Seconds)

### Prerequisites
- **Node.js 20.19+ or 22.12+** (recommended: `nvm install && nvm use` using `.nvmrc`)
- **Python 3.11+** *(only needed if editing `config/`, validating specs, running tests, or re-exporting `aero_bundle.json`)*

```bash
# 1. Install frontend dependencies
npm ci

# 2. Start the development server at http://localhost:3000
npm run dev
```

Open **`http://localhost:3000`** for the **Aero Explorer**, **`http://localhost:3000/viewer`** for the **3D VSP3 Viewer**, or **`http://localhost:3000/guide`** for the **Design Guide**.

### Frontend Build & Type-Check Commands

```bash
npm run lint      # Type-check with TypeScript (tsc --noEmit)
npm run build     # Build production bundle into dist/ (includes aero_bundle.json & models/*.vsp3)
npm run preview   # Preview the production build locally
```

### Deploy to Vercel

The included `vercel.json` builds with `npm ci` + `npm run build`, serves `dist/` (including copied `.vsp3` models and `aero_bundle.json`), and rewrites client routes (`/viewer`, `/guide`) cleanly to `index.html`. No private npm registry or token is required.

---

## Reproducible Geometry & Physics Pipeline (Python + OpenVSP)

Even without OpenVSP installed locally, Python 3 alone validates every geometric invariant, verifies script synchronization, exports the consolidated JSON bundle, and runs the test suite:

```bash
# Run the full Python CI check (validate configs + verify script sync + export JSON + unit tests)
make all
```

### Targeted Engineering Commands

```bash
# Validate ADG IV span limits, station monotonicity, fairing heights, wing continuity & pod clearance
python3 scripts/validate_configs.py --strict
python3 scripts/validate_configs.py --json

# Regenerate models/build_*.vspscript from config/ (or verify zero drift in CI)
make sync-scripts
make check-sync

# Regenerate dist/aero_bundle.json (mirrored to src/data/aero_bundle.json)
make export

# Build a single airframe/variant via the Python or OpenVSP script backend
python3 scripts/build_model.py --airframe 767-300f --variant lng --backend vspscript

# Run the Python unittest suite (config loader, validators, topological builders, parsers, exporter)
make test
```

### Full OpenVSP 3.57.1 Rebuild (Optional — Requires `vspscript`)

```bash
# Install OpenVSP 3.57.1 locally (macOS / Ubuntu Linux helper)
make install-hint

# Sync scripts, rebuild all 6 .vsp3 models, geometry/drag reports, and thin-surface polars.
# Requires a working VSPAERO binary; set OPENVSP_VSPAERO if it is not on PATH.
make run-vsp
```

**Or run reproducibly inside Docker (Ubuntu 24.04 + OpenVSP 3.57.1):**

```bash
docker build --build-arg OPENVSP_URL="<ubuntu-24.04-deb-or-zip-url>" -t dwu-openvsp .
docker run --rm -v "$PWD:/workspace" dwu-openvsp make run-vsp
```

---

## Repository Map

| Path | Role |
| --- | --- |
| [`config/`](config/) | Declarative single source of truth (`spec.json`, `fuselage_xsec.csv`, `fairing_xsec.csv`, and [`config/schema.md`](config/schema.md)). |
| [`dwu_models/`](dwu_models/) | Modular Python engine: config repository (`config_loader.py`), specification rule-chain (`validators.py`), topological builders & adapters (`builders/`), resilient OpenVSP output parsers (`parsers/`), and atomic bundle exporter (`exporter.py`). |
| [`models/`](models/) | Archived OpenVSP 3.57.1 `.vsp3` geometry files, generated `.vspscript` & `*_vsp.py` builders, `CompGeom`, `ParasiteBuildUp`, `.vspaero`, and Mach 0.80 `.polar` artifacts (see [`models/README.md`](models/README.md)). |
| [`scripts/`](scripts/) | CLI entry points: `validate_configs.py`, `sync_scripts.py`, `build_model.py`, `export_aero_bundle.py`, `run_all.sh`, `install_openvsp.sh`. |
| [`tests/`](tests/) | Python `unittest` suite verifying config schemas, geometric invariants, topological script emission, artifact parsing, and atomic exports. |
| [`src/`](src/) | React 19 + TypeScript + Tailwind CSS v4 web app: Aero Explorer (`/`), Three.js `.vsp3` CAD & Hardware Viewer (`/viewer`), and Engineering Guide (`/guide`). |
| [`docs/`](docs/) | Deep technical documentation covering lineage, architecture, and component trees. |
| [`.github/workflows/`](.github/workflows/build-models.yml) | Automated CI validating configs (`--strict`), checking script sync, running unit tests, and uploading `aero_bundle.json`. |

---

## Methodological Notes & Engineering Boundaries

- **`ParasiteBuildUp`**: Uses OpenVSP's compressible Schlichting flat-plate skin friction + Hoerner form factor at cruise (`Mach 0.8001`, `11,278 m`, `236.1 m/s`) with interference factor $Q = 1.0$ and zero excrescence allowance.
- **`VSPAERO`**: Runs thin-surface potential Vortex Lattice Method (VLM) at `Mach 0.80` across $\alpha = -2^\circ \text{ to } +10^\circ$ (internal cryo tanks excluded from external flow via `SET_FIRST_USER`, 2–4 wake iterations). Because potential VLM excludes transonic wave drag and body-fairing junction interference, Trefftz-plane wake ratios ($L/D_w = 22.00$ for `PCSSII-LNG_ADG_IV`) represent clean inviscid + baseline comparison figures rather than full-mission installed drag.
- **Coordinate System**: Meters throughout; **`+X`** aft from nose, **`+Y`** starboard wingtip, **`+Z`** up (mapped automatically into Three.js Y-up coordinates inside the browser 3D viewer).

---

## Deep-Dive Documentation

- [**Single Source of Truth & Parameter Lineage**](docs/single-source-of-truth.md) — Station-by-station geometry lineage, OpenVSP assembly, Clean vs. LNG diffs, assumptions, and source citations.
- [**System Architecture**](docs/architecture.md) — Python & React module boundaries, design patterns, pipeline flow, and CI guarantees.
- [**Component Trees & UI Hierarchy**](docs/components.md) — Aircraft component breakdown, parameter deltas, `config/` ER schema, and frontend component map.
- [**Config Schema Contract**](config/schema.md) — Complete specification for `spec.json` and cross-section CSV files.
