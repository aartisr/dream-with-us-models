# Architecture: Generic Config-Driven OpenVSP & Web Explorer Platform

This document describes the end-to-end architecture of `dream-with-us-models`: how `config/` serves as the **single source of truth**, how the `dwu_models` Python package builds both `.vspscript` and OpenVSP Python API models generically, how the rule-chain validator enforces geometric and regulatory invariants, how archived OpenVSP outputs become `dist/aero_bundle.json`, and how the modular React + TypeScript **Aero Explorer** (`src/`) renders and validates the bundle.

Companion documents:
- [`docs/single-source-of-truth.md`](single-source-of-truth.md) — full parameter lineage, line-by-line assembly mechanics, Baseline vs. LNG breakdown, assumptions, randomization audit, and citations.
- [`docs/components.md`](components.md) — per-model component trees, parameter tables, Baseline-to-LNG deltas, `config/` ER schema, and React UI component hierarchy.
- [`config/schema.md`](../config/schema.md) — complete JSON/CSV configuration contract and zero-code extension workflow.

> **Coordinate convention (all models):** SI meters; `+X` aft from the nose tip, `+Y` starboard, `+Z` up.
> **Provenance:** project-built parametric conceptual models sized to published airport-planning dimensions. They are **not** OEM CAD.

---

## 1. System Context (L0)

```mermaid
flowchart LR
    subgraph Sources["Public Source Data"]
        APM["Airport planning manuals<br/>(767-300F, A300F4-600R, MD-11F)"]
        FAA["FAA AC 150/5300-13B<br/>ADG IV limits: span < 52.12 m, tail < 18.29 m"]
    end

    subgraph Config["Single Source of Truth (config/)"]
        SPEC["config/*/spec.json<br/>shared base geometry + variant overrides"]
        CSV["fuselage_xsec.csv + fairing_xsec.csv"]
    end

    subgraph Engine["dwu_models Python Package"]
        LOAD["ConfigLoader<br/>(Repository + Inheritance Merge)"]
        VAL["ConfigValidator<br/>(6-Rule Chain)"]
        BLD["AircraftModelBuilder<br/>(Topological Scheduler)"]
        AS["AngelScriptEmitterBackend"]
        PY["OpenVSPPythonBackend"]
        PAR["Parsers<br/>(CompGeom, Parasite, Polar)"]
        EXP["AeroBundleExporter<br/>(Atomic JSON Writer)"]
    end

    subgraph Artifacts["Generated & Archived Artifacts"]
        VSPS["models/build_*.vspscript"]
        OUT["models/*.vsp3, *_CompGeom.csv,<br/>*_ParasiteBuildUp.csv, *.polar"]
        DIST["dist/aero_bundle.json<br/>(schema_version: 1)"]
    end

    subgraph Web["Aero Explorer Web App (src/)"]
        UI["React 19 + Vite 8 + Tailwind v4<br/>validateAeroBundle + ErrorBoundary"]
    end

    APM --> SPEC
    FAA --> SPEC
    SPEC --> LOAD
    CSV --> LOAD
    LOAD --> VAL
    LOAD --> BLD
    BLD --> AS --> VSPS
    BLD --> PY --> OUT
    VSPS -->|executed by OpenVSP vspscript| OUT
    OUT --> PAR --> EXP
    LOAD --> EXP
    EXP --> DIST --> UI
```

---

## 2. Software Design Patterns & Module Boundaries

### 2.1 Backend & Geometry Engine (`dwu_models/` + `scripts/`)

| Layer | Module | Pattern | Responsibility |
| --- | --- | --- | --- |
| **Domain** | `dwu_models/domain.py` | Immutable Value Objects & Enums | `XSecShapeType`, `SymmetryPlane`, `ValidationSeverity`; frozen dataclasses (`TransformSpec`, `FuselageStationSpec`, `FairingStationSpec`, `FuselageComponentSpec`, `WingSectionSpec`, `WingComponentSpec`, `PodComponentSpec`, `VSPAeroReferenceSpec`, `VariantGeometrySpec`, `AirframeSpec`, `ValidationIssue`, `ValidationReport`, `CompGeomResult`, `ParasiteDragResult`, `PolarPoint`). |
| **Errors** | `dwu_models/errors.py` | Typed Exception Hierarchy | Contextual exceptions carrying path/field/line metadata: `DwuModelsError`, `SchemaError`, `ConfigValidationError`, `GeometryBuildError`, `OpenVSPUnavailableError`, `ArtifactParseError`. |
| **Repository** | `dwu_models/config_loader.py` | Repository + Inheritance Merge | Discovers `config/*/spec.json`, parses cross-section CSV tables, deep-merges `geometry` with `variants.<id>.geometry_overrides`, applies `station_overrides`, appends wing `extra_sections`, and filters `enabled: false` components. |
| **Validation** | `dwu_models/validators.py` | Specification / Rule-Chain | Evaluates six stateless `ValidationRule` implementations: `AdgIvBoundsRule`, `StationMonotonicityRule`, `FairingConsistencyRule`, `WingContinuityRule`, `PodGeometryRule`, `ArtifactPathRule`. |
| **Builders** | `dwu_models/builders/` | Builder + Adapter / Strategy | `AircraftModelBuilder` topologically resolves parent-before-child component dependencies and delegates to a `VSPBackend` (`AngelScriptEmitterBackend` or `OpenVSPPythonBackend`), returning `BuildArtifactResult`. |
| **Parsers** | `dwu_models/parsers/` | Resilient Parser Modules | Header-driven CSV/tabular parsers (`parse_compgeom`, `parse_parasite`, `parse_polar`) resilient to column ordering changes and strict on missing metrics. |
| **Exporter** | `dwu_models/exporter.py` | Atomic Writer | `AeroBundleExporter` dynamically iterates all configured airframes and variants, aggregates parsed outputs, and writes `dist/aero_bundle.json` atomically via `tempfile.mkstemp` + `os.replace`. |
| **Compatibility** | `models/_vsp_wrapper.py` & `models/build_*_vsp.py` | Thin Adapter Facade | Preserves legacy script invocations (`python3 models/build_*.py`) by delegating directly to `ConfigLoader` + `AircraftModelBuilder` + `OpenVSPPythonBackend`. |

### 2.2 Frontend Web Application (`src/`)

| Layer | Module | Pattern | Responsibility |
| --- | --- | --- | --- |
| **Entry & Resilience** | `src/App.tsx`, `src/components/ErrorBoundary.tsx` | Error Boundary + Container | Validates `dist/aero_bundle.json` via `validateAeroBundle()`, manages active airframe/variant/tab/metric state, handles JSON export download, and catches runtime render/data failures cleanly. |
| **Schema & Guard** | `src/types/aero.ts` | Runtime Type Guard | Defines `AeroBundle`, `AirframeRecord`, `ModelVariantData`, `CompGeomEntry`, `ParasiteComponent`, and `PolarPoint`; enforces `validateAeroBundle()` before render. |
| **Pure Utilities** | `src/utils/aeroMath.ts` | Stateless Domain Helpers | Pure functions (`findPolarAtAoA`, `formatDeltaPct`, `formatMetric`, `formatArchitectureLabel`) isolated from React components. |
| **UI Components** | `src/components/` | Presentational Component Library | Modular components: `HeaderBar`, `AirframeSelector`, `MetricCard`, interactive SVG `PolarChart`, generic typed `DataTable<T>`, and `DimensionsPanel`. |
| **Build Config** | `vite.config.ts`, `tsconfig.json` | Bundler Preservation | Runs Vite 8 + React 19 + Tailwind CSS v4 on port `3000`; sets `build.emptyOutDir: false` so `npm run build` / `vite build` never deletes `dist/aero_bundle.json`. |

---

## 3. End-to-End Workflows & Pipelines

### 3.1 Python & OpenVSP Pipeline (`Makefile` / `scripts/`)

1. **Validate (`make validate`)**:
   Runs `scripts/validate_configs.py` (supports `--strict` to fail on warnings and `--json` for CI reporting), executing all six `ValidationRule` checks across every discovered airframe and variant.
2. **Sync AngelScript Builders (`make sync-scripts` / `make check-sync`)**:
   Runs `scripts/sync_scripts.py`, driving `AircraftModelBuilder` with `AngelScriptEmitterBackend` to emit deterministic `models/build_*.vspscript` files directly from `config/`. `--check` verifies zero drift without touching disk.
3. **Build Geometry & Polars (`scripts/build_model.py` or `make run-vsp`)**:
   - Single target or batch CLI:
     ```bash
     python3 scripts/build_model.py --airframe <id> --variant <variant> --backend python|vspscript [--run-vspaero]
     python3 scripts/build_model.py --all --backend vspscript
     ```
   - Full headless OpenVSP rebuild (`make run-vsp` → `scripts/run_all.sh`): runs `validate_configs.py`, syncs `.vspscript` builders, dynamically enumerates all variants via `ConfigLoader`, executes `vspscript -script <path>` for each, and exports `dist/aero_bundle.json`.
4. **Export Bundle (`make export`)**:
   Runs `scripts/export_aero_bundle.py`, parsing `*_CompGeom.csv`, `*_ParasiteBuildUp.csv`, and `*.polar` for every configured airframe/variant and atomically updating `dist/aero_bundle.json`.
5. **Automated Tests (`make test`)**:
   Runs `python3 -m unittest discover -s tests -v`:
   - `tests/test_config_loader.py` — config discovery, deep-merge overrides, CSV loading, `station_overrides`, contextual `SchemaError`.
   - `tests/test_validators.py` — ADG IV limits, station monotonicity, fairing consistency, chord continuity warnings, pod clearances, and missing artifacts.
   - `tests/test_builders.py` — topological parent-before-child ordering, cycle/missing-parent detection, `RecordingBackend` & `AngelScriptEmitterBackend` output parity.
   - `tests/test_parsers_and_exporter.py` — header-driven `CompGeom`/`ParasiteBuildUp`/`polar` parsing, malformed-file `ArtifactParseError`, and atomic `AeroBundleExporter` writes.

### 3.2 Web Explorer Workflow (`package.json`)

1. Install dependencies once: `npm install`
2. Launch interactive dev server on port `3000`: `npm run dev`
3. Type-check TypeScript sources: `npm run lint` (`tsc --noEmit`)
4. Build static bundle into `dist/` (preserving `dist/aero_bundle.json`): `npm run build`
5. Preview production build: `npm run preview`

### 3.3 Continuous Integration (`.github/workflows/build-models.yml`)

Every push to `main` and every pull request runs:
1. `python3 scripts/validate_configs.py --strict`
2. `python3 scripts/sync_scripts.py --check`
3. `python3 -m unittest discover -s tests -v`
4. Optional `workflow_dispatch` headless OpenVSP 3.57.1 rebuild (`xvfb-run -a ./scripts/run_all.sh`) when `openvsp_url` is provided
5. `python3 scripts/export_aero_bundle.py` and uploads `dist/aero_bundle.json` as an artifact.

---

## 4. Resilience & Error Handling Guarantees

- **Zero silent config-to-script drift**: `make check-sync` fails immediately if any committed `models/build_*.vspscript` differs from what `config/` generates.
- **Topological component scheduling**: `AircraftModelBuilder` resolves parent-before-child creation order regardless of JSON key ordering, raising `GeometryBuildError` on duplicate component names, missing parents, or dependency cycles.
- **Atomic bundle writes**: `AeroBundleExporter.export()` writes to a temporary file in the target directory and swaps via `os.replace`, preventing half-written JSON files on failure; `vite.config.ts` disables `emptyOutDir` so frontend builds never erase `dist/aero_bundle.json`.
- **Contextual failures**: `SchemaError` and `ArtifactParseError` attach file paths, field names, and CSV row numbers.
- **Runtime UI boundary**: `validateAeroBundle()` validates incoming bundle JSON before rendering, and `<ErrorBoundary>` prevents render exceptions from crashing the page.

---

## 5. Adding a New Airframe or Variant (Zero Code Changes)

1. Add `config/<new-id>/spec.json` and `config/<new-id>/fuselage_xsec.csv` (plus `fairing_xsec.csv` for external fairings) matching [`config/schema.md`](../config/schema.md).
2. Run `make sync-scripts` to generate the corresponding `models/build_*.vspscript` files.
3. Run `make validate` (or `validate_configs.py --strict`) to verify ADG IV limits, station monotonicity, chord continuity, and pod clearances.
4. Execute the generated `.vspscript` builders in OpenVSP 3.57.1 and run `make export`; both `dist/aero_bundle.json` and the React Aero Explorer pick up the new airframe automatically.

---

## 6. Known Consistency Notes (Preserved Explicitly)

1. **767 fairing / MLI sync**: `config/767-300f/spec.json` and the generated builder use the selected `27.6 m` fairing / `58 mm` MLI design. The `23.0 m x Ø 2.30 m` OpenVSP POD is a visual placeholder; the workbench mission calculation uses a `24.3 m` capsule.
2. **767 crown reference**: `config/767-300f/fairing_xsec.csv` documents the geometric `crown_z_m = 2.705 m` reference, while `variants.lng` preserves the `2.565 m` (`5.41 / 2 - 0.14`) blend offset used in the archived `.vsp3` model for 1:1 reproduction.
3. **VSPAERO execution & OpenVSP container notes**: `scripts/run_all.sh` requires a working VSPAERO binary before rebuilding `.vsp3` files, geometry/drag reports, all six thin-surface polars, and the bundle. This prevents a partial archive update. VSPAERO sweeps can also be invoked via `python3 scripts/build_model.py --run-vspaero` or the `vspaero` CLI. Linux OpenVSP 3.57.1 binaries target Ubuntu 24.04/26.04 (`Dockerfile` provides a reproducible containerized runtime).
