# Architecture: Generic Config-Driven OpenVSP Pipeline

This document describes the modular, config-driven architecture of `dream-with-us-models`: how `config/` acts as the **single source of truth**, how the `dwu_models` Python package builds both `.vspscript` and OpenVSP Python API models generically, how validation rules enforce engineering invariants, and how archived analyses become `dist/aero_bundle.json`.

Companion documents:
- [`docs/components.md`](components.md) — per-model component trees, parameter tables, and Baseline-to-LNG deltas.
- [`config/schema.md`](../config/schema.md) — complete JSON/CSV configuration specification.

> **Coordinate convention (all models):** meters; `+X` aft from the nose tip, `+Y` starboard, `+Z` up.
> **Provenance:** project-built parametric conceptual models sized to published airport-planning dimensions. They are **not** OEM CAD.

---

## 1. System Context (L0)

```mermaid
flowchart LR
    subgraph Sources["Public source data"]
        APM["Airport planning manuals<br/>(767F, A300F4-600, MD-11F)"]
        FAA["FAA AC 150/5300-13B<br/>ADG IV limits: span lt 52.12 m, tail lt 18.29 m"]
    end

    subgraph Config["Single Source of Truth (config/)"]
        SPEC["config/*/spec.json<br/>base geometry + variant overrides"]
        CSV["fuselage_xsec.csv + fairing_xsec.csv"]
    end

    subgraph Engine["dwu_models Python Package"]
        LOAD["ConfigLoader (Repository)"]
        VAL["ConfigValidator (Rule Chain)"]
        BLD["AircraftModelBuilder (Topological Builder)"]
        AS["AngelScriptEmitterBackend"]
        PY["OpenVSPPythonBackend"]
        EXP["AeroBundleExporter (Atomic JSON)"]
    end

    subgraph Outputs["Generated & Archived Artifacts"]
        VSPS["models/build_*.vspscript"]
        ART["models/*.vsp3 .polar CompGeom ParasiteBuildUp"]
        DIST["dist/aero_bundle.json"]
    end

    WEB["Web Aero Explorer (src/) & Engineering Notebook"]

    APM --> SPEC
    FAA --> SPEC
    SPEC --> LOAD
    CSV --> LOAD
    LOAD --> VAL
    LOAD --> BLD
    BLD --> AS --> VSPS
    BLD --> PY --> ART
    VSPS -->|executed by OpenVSP vspscript| ART
    ART --> EXP
    LOAD --> EXP
    EXP --> DIST --> WEB
```

---

## 2. Software Design Patterns & Module Boundaries

| Layer | Module | Pattern | Responsibility |
| --- | --- | --- | --- |
| **Domain** | `dwu_models/domain.py` | Immutable Value Objects | Frozen dataclasses (`AirframeSpec`, `VariantGeometrySpec`, `FuselageComponentSpec`, `WingComponentSpec`, `PodComponentSpec`, `ValidationReport`, `CompGeomResult`, `ParasiteDragResult`, `PolarPoint`). |
| **Errors** | `dwu_models/errors.py` | Typed Exception Hierarchy | Contextual exceptions (`SchemaError`, `ConfigValidationError`, `GeometryBuildError`, `OpenVSPUnavailableError`, `ArtifactParseError`). |
| **Repository** | `dwu_models/config_loader.py` | Repository + Inheritance Merge | Discovers `config/*/spec.json` dynamically, parses CSV tables, and resolves `geometry` + `variants.<id>.geometry_overrides` + `station_overrides`. |
| **Validation** | `dwu_models/validators.py` | Specification / Rule-Chain | Independent rules (`AdgIvBoundsRule`, `StationMonotonicityRule`, `FairingConsistencyRule`, `WingContinuityRule`, `PodGeometryRule`, `ArtifactPathRule`). |
| **Builders** | `dwu_models/builders/` | Builder + Adapter / Strategy | `AircraftModelBuilder` topologically resolves parent-child dependencies and drives either `OpenVSPPythonBackend` or `AngelScriptEmitterBackend`. |
| **Parsers** | `dwu_models/parsers/` | Resilient Parser Modules | Header-driven parsers for `CompGeom.csv`, `ParasiteBuildUp.csv`, and VSPAERO `.polar` files. |
| **Exporter** | `dwu_models/exporter.py` | Atomic Writer | Dynamically exports all configured airframes and variants to `dist/aero_bundle.json` via `tempfile.mkstemp` + `os.replace`. |
| **Web UI** | `src/components/`, `src/types/`, `src/utils/` | Modular React + Error Boundary | Runtime-validated `AeroBundle` loader, generic `AirframeSelector`, `PolarChart`, `DataTable`, `MetricCard`, and `DimensionsPanel`. |

---

## 3. Generic Build & Sync Pipeline

1. **Validate (`make validate`)**:
   Runs `scripts/validate_configs.py`, executing all six `ValidationRule` checks across every discovered airframe and variant.
2. **Sync AngelScript Builders (`make sync-scripts` / `make check-sync`)**:
   Runs `scripts/sync_scripts.py`, driving `AircraftModelBuilder` with `AngelScriptEmitterBackend` to emit deterministic `models/build_*.vspscript` files directly from `config/`. `make check-sync` fails CI if any `.vspscript` drifts from `config/`.
3. **Build Models (`scripts/build_model.py` or `make run-vsp`)**:
   - Generic CLI: `python3 scripts/build_model.py --airframe <id> --variant <variant> --backend python|vspscript [--run-vspaero]`
   - Batch OpenVSP rebuild: `./scripts/run_all.sh` dynamically enumerates all configured variants from `ConfigLoader`, syncs scripts, runs `vspscript`, and exports `dist/aero_bundle.json`.
   - Legacy `models/build_*_vsp.py` entrypoints delegate directly to `dwu_models` via `models/_vsp_wrapper.py`.
4. **Export (`make export`)**:
   Runs `scripts/export_aero_bundle.py`, discovering every configured airframe/variant automatically (no hard-coded `MODEL_MAP`) and atomically writing `dist/aero_bundle.json`.
5. **Test (`make test`)**:
   Runs `python3 -m unittest discover -s tests -v`, covering config loading, variant overrides, every validation rule, malformed artifact errors, atomic export, and topological model construction against both `RecordingBackend` and `AngelScriptEmitterBackend`.

---

## 4. Resilience & Error Handling Guarantees

- **Zero silent drift**: `make check-sync` guarantees committed `.vspscript` files match `config/` byte-for-byte.
- **Topological ordering**: `AircraftModelBuilder` resolves parent-before-child order automatically regardless of JSON key ordering, raising `GeometryBuildError` on missing parents or cycles.
- **Atomic bundle writes**: `AeroBundleExporter.export()` writes to a temporary file in the target directory and atomically swaps via `os.replace`, preventing half-written JSON files.
- **Strict, contextual parsing**: `SchemaError` and `ArtifactParseError` include file path, field name, or line number on every failure.
- **Runtime UI boundary**: `validateAeroBundle()` and `<ErrorBoundary>` prevent malformed bundle JSON from crashing the React explorer.

---

## 5. Known Consistency Notes (Preserved Explicitly)

1. **767 fairing / MLI prose vs. model**: `config/767-300f/spec.json` preserves the modeled `28.6 m` fairing / `92 mm` MLI (`23.0 m x Ø 2.30 m` vessel) alongside its `consistency_note` flagging reconciliation with `27.6 m / 58 mm MLI` notebook prose.
2. **767 crown reference**: `config/767-300f/fairing_xsec.csv` documents the geometric `crown_z_m = 2.705 m` reference, while `variants.lng` preserves the `2.565 m` (`5.41 / 2 - 0.14`) blend offset used in the archived `.vsp3` model for 1:1 reproduction.
3. **VSPAERO execution**: `run_all.sh` rebuilds `.vsp3` files and `CompGeom`; VSPAERO polars are executed via `scripts/build_model.py --run-vspaero` or `vspaero` CLI when an OpenVSP runtime is installed.
