# Architecture: How the Baseline and APEX-LNG Models Are Created

This document describes the end-to-end architecture of the model-generation pipeline: what the inputs are, which scripts build each `.vsp3` model, how the clean **Baseline** differs from the **APEX-LNG** concept, and how analysis artifacts (`CompGeom`, `ParasiteBuildUp`, `VSPAERO` polars) become `dist/aero_bundle.json`.

Companion document: [components.md](components.md) (per-model component trees, parameter tables, and the Baseline-to-LNG delta).

All diagrams are [Mermaid](https://mermaid.js.org/) and render on GitHub and in VS Code (Markdown Preview Mermaid support).

> **Coordinate convention (all models):** meters; `+X` aft from the nose tip, `+Y` starboard, `+Z` up.
> **Provenance:** project-built parametric conceptual models sized to published airport-planning dimensions. They are **not** OEM CAD.

---

## 1. System context (L0)

```mermaid
flowchart LR
    subgraph Sources["Public source data"]
        APM["Airport planning manuals<br/>(Boeing 767F, Airbus A300F4-600, MD-11F)"]
        FAA["FAA AC 150/5300-13B<br/>ADG IV limits: span lt 52.12 m, tail lt 18.29 m"]
        TCDS["FAA TCDS A1NM"]
    end

    subgraph Repo["dream-with-us-models repository"]
        CFG["config/<br/>spec.json + xsec CSVs"]
        VAL["scripts/validate_configs.py"]
        BLD["models/build_*.vspscript<br/>(AngelScript builders)"]
        PYB["models/build_*_vsp.py<br/>(Python API builders)"]
        ART["models/ artifacts<br/>.vsp3 .polar .vspaero<br/>CompGeom ParasiteBuildUp"]
        EXP["scripts/export_aero_bundle.py"]
        DIST["dist/aero_bundle.json"]
    end

    OVSP["OpenVSP 3.57.1<br/>vspscript + vspaero"]
    APP["dream-with-us web app<br/>and Engineering Notebook"]

    APM --> CFG
    FAA --> CFG
    TCDS --> CFG
    CFG --> VAL
    VAL -->|gate: must pass| BLD
    BLD -->|executed by| OVSP
    PYB -->|executed by| OVSP
    OVSP --> ART
    ART --> EXP
    CFG --> EXP
    EXP --> DIST
    DIST --> APP
```

---

## 2. Layered architecture (L1)

```mermaid
flowchart TB
    subgraph L1["Layer 1 - Specification (single source of truth)"]
        S1["config/767-300f/spec.json<br/>fuselage_xsec.csv, fairing_xsec.csv"]
        S2["config/a300-600f/spec.json"]
        S3["config/md-11f/spec.json"]
        S4["config/schema.md<br/>(CSV column contract)"]
    end

    subgraph L2["Layer 2 - Validation gate"]
        V1["validate_configs.py<br/>ADG IV span and tail checks<br/>monotonic x_loc_m<br/>fairing height = 2 x above-crown<br/>referenced files exist"]
    end

    subgraph L3["Layer 3 - Geometry builders"]
        B1["Baseline builders<br/>build_boeing_767_300<br/>build_airbus_a300_600f<br/>build_mcdonnell_douglas_md11f"]
        B2["LNG builders<br/>build_apex_lng<br/>build_apex_lng_a300_600f<br/>build_apex_lng_md11f"]
    end

    subgraph L4["Layer 4 - OpenVSP runtime"]
        R1["vspscript -script (AngelScript)"]
        R2["python openvsp API<br/>(--run-vspaero option)"]
    end

    subgraph L5["Layer 5 - Analyses"]
        A1["CompGeom<br/>wetted area and volume"]
        A2["ParasiteDrag build-up<br/>f, CD0 form"]
        A3["VSPAERO VLM sweep<br/>M 0.80, AoA -2..10 deg"]
    end

    subgraph L6["Layer 6 - Publication"]
        P1["export_aero_bundle.py"]
        P2["dist/aero_bundle.json<br/>schema_version 1"]
    end

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

> **Important:** the `.vspscript` builders hard-code their numeric parameters. The `config/` files are **validated against** limits and **exported alongside** the models; they are not read by the builders at build time. See [Known gaps](#9-known-gaps-and-consistency-notes).

---

## 3. Build and run pipeline (what `make run-vsp` does)

```mermaid
flowchart TD
    START(["make run-vsp"]) --> VALIDATE["make validate<br/>python3 scripts/validate_configs.py"]
    VALIDATE -->|exit 1| FAIL(["Validation failed:<br/>list of errors printed"])
    VALIDATE -->|pass| RUNALL["scripts/run_all.sh"]
    RUNALL --> CHK{"vspscript on PATH?"}
    CHK -->|no| ERR(["ERROR: run install_openvsp.sh<br/>or use Docker"])
    CHK -->|yes| LOOP

    subgraph LOOP["Sequential vspscript runs (repo root as CWD)"]
        direction TB
        L1["1 build_boeing_767_300.vspscript<br/>-> Boeing_767-300_Baseline.vsp3"]
        L2["2 build_apex_lng.vspscript<br/>-> APEX-LNG_ADG_IV.vsp3"]
        L3["3 build_airbus_a300_600f.vspscript<br/>-> Airbus_A300-600F_Baseline.vsp3"]
        L4["4 build_apex_lng_a300_600f.vspscript<br/>-> APEX-LNG_A300-600F.vsp3"]
        L5["5 build_mcdonnell_douglas_md11f.vspscript<br/>-> McDonnell_Douglas_MD-11F_Baseline.vsp3"]
        L6["6 build_apex_lng_md11f.vspscript<br/>-> APEX-LNG_MD-11F.vsp3"]
        L1 --> L2 --> L3 --> L4 --> L5 --> L6
    end

    LOOP --> EXPORT["python3 scripts/export_aero_bundle.py"]
    EXPORT --> OUT(["dist/aero_bundle.json"])
```

Notes:

- `make all` = `validate` + `export` only. It needs **no OpenVSP**, because it parses the archived analysis files already committed in `models/`.
- The scripts use repo-relative paths (`models/...`), so run them from the repository root.
- The `.vspscript` builders write the `.vsp3` and print `CompGeom` totals. They do **not** run VSPAERO. The archived `.polar` / `.vspaero` files come from a separate VSPAERO run (the Python builders expose `--run-vspaero`).

---

## 4. Inside one builder script (common template)

Every `build_*.vspscript` follows the same skeleton. Baseline and LNG variants differ only in the steps marked **LNG only**.

```mermaid
flowchart TD
    A["ClearVSPModel()"] --> B["1. Fuselage<br/>AddGeom FUSELAGE<br/>InsertXSec until 10 stations<br/>setFuseStation x10"]
    B --> C{"Which variant?"}
    C -->|"767 / A300 LNG"| D["2. Dorsal conformal spine fairing<br/>AddGeom FUSELAGE, child of fuselage<br/>7 stations D_0..D_6<br/>LNG only"]
    D --> E["3. Cryogenic vessel<br/>AddGeom POD, child of fairing<br/>Al-Li 2195 with MLI<br/>LNG only"]
    C -->|"MD-11F LNG"| E2["2. Twin internal vessels<br/>AddGeom POD, child of fuselage<br/>Sym XZ mirrors second tank<br/>LNG only"]
    C -->|"Any baseline"| F
    E --> F
    E2 --> F
    F["Main wing<br/>AddGeom WING, Sym XZ<br/>InsertXSec for Yehudi break (and winglet)<br/>SetDriverGroup SPAN, ROOTC, TIPC<br/>per-section span, chords, sweep, dihedral, twist, camber, t/c"]
    F --> G["Horizontal stabilizer<br/>WING, Sym XZ"]
    G --> H["Vertical stabilizer<br/>WING, rotated 90 deg, Sym NONE"]
    H --> I["Nacelles<br/>POD child of wing (767, A300)<br/>MD-11F: wing pair plus tail No.2 on vstab"]
    I --> J["Update()"]
    J --> K["WriteVSPFile(models/*.vsp3, SET_ALL)"]
    K --> L["Print wing, hstab, vstab area and span"]
    L --> M["ComputeCompGeom(SET_ALL)<br/>FindLatestResultsID Comp_Geom<br/>print Wet Area, Theo Area, Wet Vol"]
```

### `setFuseStation()` helper

Each fuselage cross-section is positioned with the helper defined at the top of every script:

| Argument | Meaning | OpenVSP parameter |
| --- | --- | --- |
| `x_pct` | station x / fuselage length | `XLocPercent` |
| `z_pct` | vertical centerline shift / length | `ZLocPercent` |
| `width`, `height` | full width / full height (m) | `Super_Width`, `Super_Height` |
| shape | `XS_POINT`, `XS_ELLIPSE`, `XS_SUPER_ELLIPSE` | `ChangeXSecShape` |
| `super_n` | super-ellipse exponent (2.0 ellipse, 2.3 to 2.35 freighter barrel) | `Super_M`, `Super_N` |

---

## 5. Geometry composition: Baseline vs LNG (767-300F example)

OpenVSP parent/child attachment is shown with arrows. The parent passed to `AddGeom` determines how the child inherits its transform.

```mermaid
flowchart TB
    subgraph BASE["Boeing_767-300_Baseline.vsp3 (clean)"]
        direction TB
        BF["Fuselage_767_300<br/>L 54.94 m, 5.03 x 5.41 m barrel"]
        BW["Main_Wing_767_300<br/>span 47.57 m, no winglets"]
        BH["Horizontal stabilizer"]
        BV["Vertical stabilizer"]
        BN["Nacelle CF6-80C2 class"]
        BF --> BW
        BF --> BH
        BF --> BV
        BW --> BN
    end

    subgraph LNG["APEX-LNG_ADG_IV.vsp3 (concept)"]
        direction TB
        LF["Fuselage_ADG_IV<br/>L 54.9 m, same barrel"]
        LD["Dorsal_Conformal_Spine_Fairing<br/>x 11.4 to 40.0 m, 28.6 m long"]
        LT["LNG_Vessel_AlLi2195_92mm_MLI<br/>23.0 m x D 2.30 m"]
        LW["Main_Wing_ADG_IV<br/>plus blended winglet, span 48.51 m"]
        LH["Horizontal_Stabilizer"]
        LV["Vertical_Stabilizer"]
        LN["Nacelles_CF6_80C2_Twin"]
        LF --> LD
        LD --> LT
        LF --> LW
        LF --> LH
        LF --> LV
        LW --> LN
    end

    BASE -. "adds: dorsal fairing, vessel,<br/>winglet (extra wing section)" .-> LNG
```

Full differences are in [components.md, section 4](components.md#4-baseline-to-lng-delta-summary).

---

## 6. Per-airframe tank architecture

```mermaid
flowchart LR
    subgraph Common["Shared by all 6 builders"]
        C1["Fuselage via 10 setFuseStation calls"]
        C2["Wing, HStab, VStab via SetDriverGroup"]
        C3["Nacelles as POD geoms"]
        C4["WriteVSPFile + ComputeCompGeom"]
    end

    subgraph Dorsal["Dorsal conformal spine (767, A300)"]
        D1["Child FUSELAGE 'Dorsal_Conformal_Spine_Fairing'<br/>7 super-ellipse stations"]
        D2["Single POD vessel inside the spine<br/>L 23.0 m, D 2.30 m<br/>FineRatio = L / R = 20.0"]
        D1 --> D2
    end

    subgraph Internal["Twin internal aft cylinders (MD-11F)"]
        I1["No external fairing:<br/>aft D 6.02 m barrel hosts the tanks"]
        I2["Twin POD vessels at y = +/-1.18 m<br/>x 35.0 to 46.8 m, L 11.8 m, D 2.15 m<br/>Sym XZ mirrors the second tank"]
        I1 --> I2
    end

    Common --> Dorsal
    Common --> Internal
```

The MD-11F twin tanks are sized so the total enclosed cryogenic volume matches the 23 m dorsal single-tube concept (per the script comment).

---

## 7. Analysis and data-export flow

```mermaid
flowchart LR
    VSP3["*.vsp3 model"]

    subgraph OVSP["OpenVSP 3.57.1"]
        CG["ComputeCompGeom<br/>(inside builder script)"]
        PD["ParasiteDrag analysis<br/>flat-plate Schlichting Cf<br/>Hoerner form factor<br/>M 0.8001, 11,278 m, 236.1 m/s<br/>Q = 1.0, no excrescence"]
        VA["VSPAERO thin-surface VLM<br/>M 0.80, AoA -2..10 deg<br/>vessels excluded via SET_FIRST_USER<br/>2 to 4 wake iterations"]
    end

    VSP3 --> CG
    VSP3 --> PD
    VSP3 --> VA

    CG --> F1["*_CompGeom.csv / .txt"]
    PD --> F2["*_ParasiteBuildUp.csv"]
    VA --> F3["*.polar"]
    VA --> F4["*.vspaero<br/>(Sref, Cref, Bref, Xcg ...)"]

    F1 --> P1["parse_compgeom<br/>wet and theo area/volume per component"]
    F2 --> P2["parse_parasite<br/>f, CD0 form, per-component FF, Re, Cf"]
    F3 --> P3["parse_polar<br/>CL, CD, L/D, CLw, CDw, LoDw, E, CMy"]

    SPEC["config/*/spec.json<br/>name, tank_architecture,<br/>published_macro_dims"] --> BUNDLE

    P1 --> BUNDLE["airframes[id].clean and .lng"]
    P2 --> BUNDLE
    P3 --> BUNDLE
    BUNDLE --> JSON["dist/aero_bundle.json"]
```

`MODEL_MAP` in [export_aero_bundle.py](../scripts/export_aero_bundle.py) binds each airframe id to its clean and LNG file prefixes:

| Airframe id | Clean prefix | LNG prefix |
| --- | --- | --- |
| `767-300f` | `Boeing_767-300_Baseline` | `APEX-LNG_ADG_IV` |
| `a300-600f` | `Airbus_A300-600F_Baseline` | `APEX-LNG_A300-600F` |
| `md-11f` | `McDonnell_Douglas_MD-11F_Baseline` | `APEX-LNG_MD-11F` |

---

## 8. Execution environments

```mermaid
flowchart TB
    DEV["Developer machine"]

    DEV --> PY["Python 3 only<br/>make all<br/>validate + export from archived files"]
    DEV --> LOCAL["Local OpenVSP 3.57.1<br/>macOS: /Applications/OpenVSP on PATH<br/>Ubuntu: /opt/openvsp<br/>make run-vsp"]
    DEV --> DOCK["Docker<br/>ubuntu:24.04 image<br/>make docker-build<br/>OPENVSP_URL build arg"]

    DOCK --> DI["Image contents<br/>python3, xvfb, libgl1, libglu1<br/>OpenVSP unzipped to /opt/openvsp<br/>symlinks: vspscript, vspaero<br/>WORKDIR /workspace"]
    DI --> DR["docker run -v PWD:/workspace dwu-openvsp make run-vsp"]

    PY --> OUT1["dist/aero_bundle.json"]
    LOCAL --> OUT2["rebuilt .vsp3 + dist/aero_bundle.json"]
    DR --> OUT2
```

The 767 LNG concept can also be built alone with [models/run_openvsp.sh](../models/run_openvsp.sh), which prefers `vspscript` and falls back to the Python `openvsp` bindings (`build_apex_lng_vsp.py`).

---

## 9. Known gaps and consistency notes

1. **Specs are not builder inputs.** Builders embed numbers directly; `validate_configs.py` checks `config/` against ADG IV limits and that referenced files exist, but it does not compare `config/` values to the `.vspscript` values.
2. **767 fairing/MLI mismatch (also in the README).** The script models a 28.6 m fairing / 92 mm MLI; downstream notebook prose uses 27.6 m / 58 mm MLI. Reconcile before design freeze.
3. **Crown reference mismatch.** `build_apex_lng.vspscript` computes `crown_z = 5.41 / 2 - 0.14 = 2.565 m`, while `config/767-300f/fairing_xsec.csv` and the script comments use `crown_z_m = 2.705 m`.
4. **Two builder flavors.** `build_*.vspscript` (AngelScript) and `build_*_vsp.py` (Python API) describe the same airframes independently. Keep them in sync when editing either.
5. **Only the 767 has CSV station tables** in `config/`; A300 and MD-11F have `spec.json` only.
6. **VSPAERO is not run by `run_all.sh`.** Polars in `models/` are archived results from a separate run.
