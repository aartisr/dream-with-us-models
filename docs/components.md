# Component Diagrams: OpenVSP Aircraft Models & Web Explorer UI

Per-model parametric component trees, parameter tables, Baseline-to-LNG deltas, `config/` entity relationships, and the Web Aero Explorer component architecture. Generated `.vspscript` builders in `models/` are synthesized directly from `config/*/spec.json` and companion cross-section CSVs by `dwu_models` (`make sync-scripts`). See [`architecture.md`](architecture.md) for the full pipeline.

Units: **SI meters** unless noted (`+X` aft from nose tip, `+Y` starboard, `+Z` up).

---

## 1. Model Inventory

| Airframe | Config Spec | Clean Builder → `.vsp3` | LNG Builder → `.vsp3` | Tank Arrangement |
| --- | --- | --- | --- | --- |
| **Boeing 767-300F** | `config/767-300f/spec.json` | `build_boeing_767_300.vspscript` → `Boeing_767-300_Baseline.vsp3` | `build_pcssii_lng.vspscript` → `PCSSII-LNG_ADG_IV.vsp3` | Dorsal conformal spine |
| **Airbus A300F4-600R** | `config/a300-600f/spec.json` | `build_airbus_a300_600f.vspscript` → `Airbus_A300-600F_Baseline.vsp3` | `build_pcssii_lng_a300_600f.vspscript` → `PCSSII-LNG_A300-600F.vsp3` | Dorsal conformal spine |
| **MD-11F Trijet** | `config/md-11f/spec.json` | `build_mcdonnell_douglas_md11f.vspscript` → `McDonnell_Douglas_MD-11F_Baseline.vsp3` | `build_pcssii_lng_md11f.vspscript` → `PCSSII-LNG_MD-11F.vsp3` | Twin internal aft cylinders |

All six legacy `models/build_*_vsp.py` entrypoints delegate to `models/_vsp_wrapper.py` and the generic `AircraftModelBuilder` in `dwu_models/` (or invoke `python3 scripts/build_model.py --airframe <id> --variant clean|lng`).

---

## 2. OpenVSP Component Diagram: Baseline Models

All three baseline variants share a common OpenVSP component topology declared in each airframe's `geometry` block (`fuselages`, `wings`, `pods`) and resolved topologically by `AircraftModelBuilder`.

```mermaid
classDiagram
    class Fuselage {
        <<FUSELAGE>>
        +10 cross-sections via fuselage_xsec.csv
        +Tess_U 32 / Tess_W 28
    }
    class MainWing {
        <<WING>>
        +Sym_Planar_Flag = SYM_XZ
        +Driver group SPAN, ROOTC, TIPC
        +Sections: inboard, outboard (MD-11F adds winglet)
    }
    class HorizontalStabilizer {
        <<WING>>
        +Sym_Planar_Flag = SYM_XZ
    }
    class VerticalStabilizer {
        <<WING>>
        +X_Rel_Rotation = 90 deg
        +Sym_Planar_Flag = SYM_NONE
    }
    class Nacelle {
        <<POD>>
        +Length, FineRatio = L / R
        +Sym_Planar_Flag = SYM_XZ
    }
    class TailNacelle {
        <<POD, MD-11F only>>
        +Engine No.2 mounted on VStab
    }
    Fuselage "1" *-- "1" MainWing : parent
    Fuselage "1" *-- "1" HorizontalStabilizer : parent
    Fuselage "1" *-- "1" VerticalStabilizer : parent
    MainWing "1" *-- "1" Nacelle : parent (mirrored pair)
    VerticalStabilizer "1" *-- "0..1" TailNacelle : parent
```

### Baseline Parameters (`variants.clean`)

| Component | Boeing 767-300F | Airbus A300F4-600R | MD-11F Trijet |
| --- | --- | --- | --- |
| **Fuselage length** | `54.94 m` | `54.08 m` | `61.62 m` |
| **Fuselage section** | `5.03 W × 5.41 H` super-ellipse (`n = 2.35`) | `5.64 m` circular | `6.02 m` circular |
| **Wing X / Z location** | `19.2 m / -0.95 m` | `18.8 m / -1.15 m` | `21.8 m / -1.15 m` |
| **Wing sections** | 2 panels (`7.642 m`, `16.274 m`), no winglet | 2 panels (`7.431 m`, `15.082 m`), no winglet | 3 panels (`8.446 m`, `17.144 m`, winglet `2.60 m`) |
| **Wing projected span** | `47.57 m` | `44.84 m` | `51.97 m` (with winglets) |
| **HStab X / Z** | `46.2 m / 0.95 m` (`span = 9.401 m`) | `45.2 m / 1.15 m` (`span = 8.175 m`) | `52.8 m / 1.05 m` (`span = 10.760 m`) |
| **VStab X / Z** | `43.2 m / 1.95 m` (`span = 11.195 m`) | `42.4 m / 2.05 m` (`span = 11.67 m`) | `49.0 m / 2.25 m` (`span = 12.34 m`) |
| **Wing nacelles** | Pair at `X = 20.5, Y = ±7.8, Z = -1.95`, `L = 4.65` | Pair at `X = 20.1, Y = ±7.8, Z = -2.15`, `L = 4.65` | Pair at `X = 24.4, Y = ±9.3, Z = -2.15`, `L = 4.65` |
| **Tail nacelle** | None | None | `X = 49.6, Z = 5.45, L = 8.40, D = 2.67` |
| **Output `.vsp3`** | `Boeing_767-300_Baseline.vsp3` | `Airbus_A300-600F_Baseline.vsp3` | `McDonnell_Douglas_MD-11F_Baseline.vsp3` |

---

## 3. OpenVSP Component Diagrams: PCSSII-LNG Concepts (`variants.lng`)

### 3.1 Boeing 767-300F: `PCSSII-LNG_ADG_IV.vsp3` (Dorsal Conformal Spine)

```mermaid
flowchart TB
    FUSE["Fuselage_ADG_IV<br/>L 54.90 m, 10 stations<br/>barrel 5.03 W x 5.41 H, n 2.35"]
    DORS["Dorsal_Conformal_Spine_Fairing<br/>X_Rel 11.6, Z_Rel 2.565 m<br/>L 27.6 m, 7 stations D_0..D_6<br/>max 3.30 W x 2.64 H, n 2.6"]
    TANK["LNG_Vessel_AlLi2195_58mm_MLI<br/>POD, X 13.9 to 36.9 m<br/>L 23.0 m, D 2.30 m, FineRatio 20.0<br/>Z_Rel 2.71 m"]
    WING["Main_Wing_ADG_IV<br/>X 19.2, Z -0.95, Sym XZ<br/>3 sections: inboard, outboard, winglet"]
    HS["Horizontal_Stabilizer<br/>X 46.2, Z 0.95, span 9.391 m"]
    VS["Vertical_Stabilizer<br/>X 43.2, Z 1.95, X_rot 90 deg, span 11.20 m"]
    NAC["Nacelles_CF6_80C2_Twin<br/>X 20.5, Y +/-7.8, Z -1.95<br/>D 2.72 m, L 4.90 m"]

    FUSE --> DORS --> TANK
    FUSE --> WING --> NAC
    FUSE --> HS
    FUSE --> VS
```

Wing panel parameters (`config/767-300f/spec.json` → `variants.lng`):

| Section | Span | Root chord | Tip chord | LE sweep | Dihedral | Twist | t/c |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `XSec_1` inboard | `7.642` | `9.85` | `7.05` | `31.5°` | `6.0°` | `2.0°` | `0.14 → 0.12` |
| `XSec_2` outboard | `16.289` | `7.05` | `2.50` | `31.5°` | `6.0°` | `-2.5°` | `0.10` |
| `XSec_3` winglet (`extra_sections`) | `2.20` | `2.50` | `1.05` | `36.0°` | `78.0°` | `0.0°` | `0.08` |

Dorsal fairing stations (`D_0 .. D_6`):

| Station | `x_loc_m` (local) | `full_width_m` | `full_height_m` | `shape_type` | `super_m` |
| --- | ---: | ---: | ---: | --- | ---: |
| `D_0` | `0.0` | `0.70` | `0.20` | `Ellipse` | `2.0` |
| `D_1` | `3.28` | `3.10` | `2.30` | `SuperEllipse` | `2.4` |
| `D_2` | `7.91` | `3.30` | `2.56` | `SuperEllipse` | `2.6` |
| `D_3` | `13.51` | `3.30` | `2.64` | `SuperEllipse` | `2.6` |
| `D_4` | `19.11` | `3.30` | `2.56` | `SuperEllipse` | `2.6` |
| `D_5` | `23.93` | `3.05` | `2.24` | `SuperEllipse` | `2.4` |
| `D_6` | `27.6` | `0.65` | `0.16` | `Ellipse` | `2.0` |

(See [`config/767-300f/fairing_xsec.csv`](../config/767-300f/fairing_xsec.csv) for explicit `height_above_crown_m` and `crown_z_m = 2.705 m` reference definitions.)

### 3.2 Airbus A300F4-600R: `PCSSII-LNG_A300-600F.vsp3` (Dorsal Conformal Spine)

```mermaid
flowchart TB
    FUSE["Fuselage_A300_600F<br/>L 54.08 m, circular D 5.64 m"]
    DORS["Dorsal_Conformal_Spine_Fairing<br/>X_Rel 11.2, Z_Rel 2.68 m<br/>L 28.6 m, 7 stations D_0..D_6"]
    TANK["LNG_Vessel_AlLi2195_58mm_MLI<br/>POD, X 14.0, Z_Rel 2.82 m<br/>L 23.0 m, D 2.30 m, FineRatio 20.0"]
    WING["Main_Wing_A300_PCSSII_LNG<br/>X 18.8, Z -1.15<br/>adds XSec_3 winglet (span 2.20 m)<br/>44.84 m clean -> 45.75 m Bref"]
    HS["Horizontal_Stabilizer_A300<br/>X 45.2, Z 1.15"]
    VS["Vertical_Stabilizer_A300<br/>X 42.4, Z 2.05, X_rot 90 deg"]
    NAC["Nacelles_CF6_80C2_Twin<br/>X 20.1, Y +/-7.8, Z -2.15<br/>D 2.72 m, L 4.90 m"]

    FUSE --> DORS --> TANK
    FUSE --> WING --> NAC
    FUSE --> HS
    FUSE --> VS
```

### 3.3 MD-11F Trijet: `PCSSII-LNG_MD-11F.vsp3` (Twin Internal Aft Tanks)

```mermaid
flowchart TB
    FUSE["Fuselage_MD11F_PCSSII_LNG<br/>L 61.62 m, circular D 6.02 m"]
    TANK["LNG_Vessels_Twin_Internal_AlLi2195<br/>POD, Sym XZ<br/>X 35.0 m, Y +/-1.18 m, Z 0.75 m<br/>L 11.8 m, D 2.15 m, FineRatio 10.977"]
    WING["Main_Wing_MD11F_PCSSII_LNG<br/>X 21.8, Z -1.15<br/>3 sections incl. winglet (51.98 m Bref)"]
    HS["Horizontal_Stabilizer_MD11<br/>X 52.8, Z 1.05"]
    VS["Vertical_Stabilizer_MD11<br/>X 49.0, Z 2.25, X_rot 90 deg"]
    NW["Nacelles_CF6_80C2_Wing_Pair<br/>X 24.4, Y +/-9.3, Z -2.15<br/>D 2.72 m, L 4.90 m"]
    NT["Nacelle_CF6_80C2_Tail_No2<br/>X 49.6, Z 5.45<br/>D 2.72 m, L 8.65 m"]

    FUSE --> TANK
    FUSE --> WING --> NW
    FUSE --> HS
    FUSE --> VS --> NT
```

`PodGeometryRule` enforces the internal radial envelope check on `LNG_Vessels_Twin_Internal_AlLi2195`: $\sqrt{1.18^2 + 0.75^2} + 2.15 / 2 = 2.473\text{ m} \le 3.01\text{ m}$ fuselage barrel radius.

---

## 4. Baseline-to-LNG Delta Summary

```mermaid
flowchart LR
    subgraph Added["Added in variants.lng"]
        A1["Dorsal spine fairing (767, A300)"]
        A2["Cryogenic vessel POD(s) (all 3)"]
        A3["Blended winglet extra_section (767, A300)"]
    end
    subgraph Changed["Modified via geometry_overrides"]
        C1["Wing nacelles: L 4.65 -> 4.90 m, D 2.67 -> 2.72 m"]
        C2["MD-11F tail nacelle: L 8.40 -> 8.65 m, D 2.67 -> 2.72 m"]
        C3["767 fuselage aft station: 54.94 -> 54.90 m"]
    end
    subgraph Inherited["Inherited Unchanged from geometry"]
        S1["Main fuselage barrel & nose stations"]
        S2["Main wing inboard/outboard planform"]
        S3["Horizontal & vertical stabilizers"]
    end
```

| Metric | Boeing 767-300F (Clean → LNG) | Airbus A300F4-600R (Clean → LNG) | MD-11F Trijet (Clean → LNG) | Source |
| --- | ---: | ---: | ---: | --- |
| **CompGeom $S_{wet}$ ($\text{m}^2$)** | `1,510.48 → 1,598.41` (`+5.8%`) | `1,480.53 → 1,568.39` (`+5.9%`) | `1,874.39 → 1,879.37` (`+0.3%`) | `dist/aero_bundle.json` |
| **CompGeom Wet Vol ($\text{m}^3$)** | `1,048.60 → 1,156.20` | `1,137.30 → 1,248.51` | `1,500.45 → 1,504.39` | `dist/aero_bundle.json` |
| **Parasite Drag Area $f$ ($\text{m}^2$)** | `4.0319 → 4.2452` | `3.9140 → 4.1217` | `4.8569 → 4.8610` | `dist/aero_bundle.json` |
| **Form $C_{D,0}$** | `0.01417 → 0.01451` | `0.01500 → 0.01540` | `0.01447 → 0.01448` | `dist/aero_bundle.json` |
| **VSPAERO $L/D_w$ (M 0.80, $2^\circ$)** | `21.37 → 22.00` | `20.99 → 21.48` | `21.71 → 21.71` | `dist/aero_bundle.json` |

---

## 5. Configuration Schema (`config/`) & Validation Rules

All three airframe folders (`config/767-300f/`, `config/a300-600f/`, `config/md-11f/`) store a `spec.json` and `fuselage_xsec.csv`, and the dorsal-spine concepts (`767-300f`, `a300-600f`) also include `fairing_xsec.csv`.

```mermaid
erDiagram
    SPEC_JSON ||--|| FUSELAGE_XSEC_CSV : "required per airframe (stations_csv)"
    SPEC_JSON ||--o| FAIRING_XSEC_CSV : "dorsal-spine airframes (767, A300)"
    SPEC_JSON {
        string id
        string name
        string tank_architecture
        object published_macro_dims
        object vspaero_conditions
        object geometry "shared base fuselages, wings, pods"
        object variants "clean + lng overrides & output paths"
    }
    FUSELAGE_XSEC_CSV {
        string station_id
        float x_loc_m
        float full_width_m
        float full_height_m
        float z_center_offset_m
        float top_tan_deg
        float bot_tan_deg
        enum shape_type
        float super_m
        enum source_type
        text notes
    }
    FAIRING_XSEC_CSV {
        string station_id
        float x_loc_m
        float full_width_m
        float height_above_crown_m
        float full_super_height_m
        float crown_z_m
        float blend_angle_deg
        float crown_radius_factor
        float super_m
        enum source_type
        text notes
    }
```

### Validation Rule Chain (`dwu_models/validators.py`)

Executed by `python3 scripts/validate_configs.py` (`make validate`):

1. **`AdgIvBoundsRule`** — Published wingspan and computed main-wing projected span (accounting for dihedral and `SYM_XZ`) are strictly below `wingspan_adg_iv_limit_m` (`52.12 m`); published tail height is below `18.29 m`.
2. **`StationMonotonicityRule`** — `x_loc_m` is strictly increasing across `fuselage_xsec.csv` and resolved fuselage/fairing components; widths, heights, and lengths are positive; `super_m >= 1.0`.
3. **`FairingConsistencyRule`** — `fairing_xsec.csv` stations have strictly increasing `x_loc_m` and `full_super_height_m == 2 * height_above_crown_m` (tolerance `< 1e-3`).
4. **`WingContinuityRule`** — All wing section spans and chords are positive; warns if adjacent section `root_chord_m` differs from previous `tip_chord_m`.
5. **`PodGeometryRule`** — Pod `length_m`, `diameter_m`, and `fine_ratio` are positive; warns if `fine_ratio` drifts from $L / R$ by `> 0.05`; verifies internal fuselage-mounted cryo vessels satisfy $\sqrt{y^2 + z^2} + D/2 \le R_{\text{fuselage}}$.
6. **`ArtifactPathRule`** — Every declared `vsp3_path`, `vspscript_path`, `python_script_path`, `_CompGeom.csv`, `_ParasiteBuildUp.csv`, and `.polar` file exists on disk.

---

## 6. Generic Build & Export Sequence

```mermaid
sequenceDiagram
    actor Dev as Developer / CI
    participant Make as Makefile / scripts
    participant Load as ConfigLoader
    participant Val as ConfigValidator
    participant Bld as AircraftModelBuilder
    participant VSP as OpenVSP (vspscript / Python)
    participant Exp as AeroBundleExporter
    participant Web as Aero Explorer (src/)

    Dev->>Make: make all / make run-vsp
    Make->>Load: discover config/*/spec.json + CSVs
    Load-->>Make: immutable AirframeSpec map
    Make->>Val: evaluate 6 ValidationRules
    Val-->>Make: ValidationReport (0 errors)
    Make->>Bld: sync_scripts.py (AngelScriptEmitterBackend)
    Bld-->>Make: deterministic models/build_*.vspscript
    opt OpenVSP runtime installed
        Make->>VSP: vspscript -script models/build_*.vspscript
        VSP-->>Make: write .vsp3, CompGeom, ParasiteBuildUp, polar
    end
    Make->>Exp: export_aero_bundle.py
    Exp->>Exp: parse CompGeom, Parasite, Polar per variant
    Exp-->>Dev: atomic write dist/aero_bundle.json
    Web->>Web: validateAeroBundle() -> render UI
```

---

## 7. Web Aero Explorer Component Tree (`src/`)

The Vite 8 + React 19 + TypeScript web application (`npm run dev` on port `3000`) renders `dist/aero_bundle.json` dynamically without hardcoding airframe IDs:

```mermaid
flowchart TB
    MAIN["src/main.tsx"] --> APP["App (src/App.tsx)"]
    APP --> EB["ErrorBoundary<br/>(catches bundle/render errors)"]
    EB --> CONTENT["AeroExplorerContent<br/>validateAeroBundle(dist/aero_bundle.json)"]
    CONTENT --> HB["HeaderBar<br/>brand, section links, Export JSON button"]
    CONTENT --> AS["AirframeSelector<br/>dynamic selector from bundle.airframes"]
    CONTENT --> MC["MetricCard x4<br/>Swet, Wet Vol, f, M 0.80 L/Dw"]
    CONTENT --> PC["PolarChart<br/>interactive SVG L/Dw, CLw, CDw vs AoA"]
    CONTENT --> DT["DataTable&lt;T&gt;<br/>Polar / CompGeom / Parasite tabs + totals"]
    CONTENT --> DP["DimensionsPanel<br/>ADG IV macro bounds + CLI cheatsheet"]
```

Supporting modules:
- **`src/types/aero.ts`** — `AeroBundle` interfaces and `validateAeroBundle()` runtime guard.
- **`src/utils/aeroMath.ts`** — `findPolarAtAoA()`, `formatDeltaPct()`, `formatMetric()`, and `formatArchitectureLabel()`.
