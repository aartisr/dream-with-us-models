# Component Diagrams: Baseline and APEX-LNG Models

Per-model component trees and parameter tables, extracted from the `models/build_*.vspscript` builders. See [architecture.md](architecture.md) for the pipeline.

Units: meters unless noted. `+X` aft from nose, `+Y` starboard, `+Z` up.

---

## 1. Model inventory

| Airframe | Baseline builder -> output | LNG builder -> output | Tank arrangement |
| --- | --- | --- | --- |
| Boeing 767-300F | `build_boeing_767_300.vspscript` -> `Boeing_767-300_Baseline.vsp3` | `build_apex_lng.vspscript` -> `APEX-LNG_ADG_IV.vsp3` | Dorsal conformal spine |
| Airbus A300F4-600R | `build_airbus_a300_600f.vspscript` -> `Airbus_A300-600F_Baseline.vsp3` | `build_apex_lng_a300_600f.vspscript` -> `APEX-LNG_A300-600F.vsp3` | Dorsal conformal spine |
| MD-11F | `build_mcdonnell_douglas_md11f.vspscript` -> `McDonnell_Douglas_MD-11F_Baseline.vsp3` | `build_apex_lng_md11f.vspscript` -> `APEX-LNG_MD-11F.vsp3` | Twin internal aft cylinders |

Each builder has a Python-API twin (`build_*_vsp.py`).

---

## 2. Component diagram: Baseline models

All three baselines share the same component set. The class diagram shows the OpenVSP geometry types and their attachments.

```mermaid
classDiagram
    class Fuselage {
        <<FUSELAGE>>
        +10 cross-sections via setFuseStation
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
        +Engine No.2 on vstab
    }
    Fuselage "1" *-- "1" MainWing : parent
    Fuselage "1" *-- "1" HorizontalStabilizer : parent
    Fuselage "1" *-- "1" VerticalStabilizer : parent
    MainWing "1" *-- "1" Nacelle : parent (mirrored pair)
    VerticalStabilizer "1" *-- "0..1" TailNacelle : parent
```

### Baseline parameters

| Component | 767-300F | A300-600F | MD-11F |
| --- | --- | --- | --- |
| Fuselage length | 54.94 | 54.08 | 61.62 |
| Fuselage section | 5.03 W x 5.41 H super-ellipse (n 2.35) | 5.64 circular | 6.02 circular |
| Wing X / Z location | 19.2 / -0.95 | 18.8 / -1.15 | 21.8 / -1.15 |
| Wing sections | 2 panels (inboard, outboard), no winglet | 2 panels (XSec_1 span 7.431, XSec_2 span 15.082) | 3 (8.446, 17.144, winglet 2.60) |
| Wing projected span | 47.57 | 44.84 | 51.97 (with winglets) |
| HStab X / Z | 46.2 / 0.95 (XSec_1 span 9.401) | 45.2 / 1.15 (XSec_1 span 8.175) | 52.8 / 1.05 (XSec_1 span 10.760) |
| VStab X / Z | 43.2 / 1.95 (span 11.195) | 42.4 / 2.05 (span 11.67) | 49.0 / 2.25 (span 12.34) |
| Wing nacelles | pair at y +/-7.8, L 4.65 | pair, L 4.65 | pair at X 24.4, L 4.65 |
| Tail nacelle | none | none | X 49.6, Z 5.45, L 8.40 |
| Output | `Boeing_767-300_Baseline.vsp3` | `Airbus_A300-600F_Baseline.vsp3` | `McDonnell_Douglas_MD-11F_Baseline.vsp3` |

The 767 baseline is aligned with `build_apex_lng` (same locations and sweep) for clean A/B comparison; stabilizer spans differ by a few millimeters (9.401 vs 9.391 and 11.195 vs 11.2).

---

## 3. Component diagrams: LNG models

### 3.1 767-300F: `APEX-LNG_ADG_IV.vsp3` (dorsal spine)

```mermaid
flowchart TB
    FUSE["Fuselage_ADG_IV<br/>L 54.9 m, 10 stations<br/>barrel 5.03 W x 5.41 H, n 2.35"]
    DORS["Dorsal_Conformal_Spine_Fairing<br/>X_Rel 11.4, Z_Rel crown_z<br/>L 28.6 m, 7 stations D_0..D_6<br/>max 3.30 W x 2.64 H, n 2.6"]
    TANK["LNG_Vessel_AlLi2195_92mm_MLI<br/>POD, X 14.2 to 37.2 m<br/>L 23.0 m, D 2.30 m, FineRatio 20.0<br/>Z_Rel 2.71"]
    WING["Main_Wing_ADG_IV<br/>X 19.2, Z -0.95, Sym XZ<br/>3 sections: inboard, outboard, winglet"]
    HS["Horizontal_Stabilizer<br/>X 46.2, Z 0.95<br/>span 18.6 m, S about 62.8 m2"]
    VS["Vertical_Stabilizer<br/>X 43.2, Z 1.95, rotated 90 deg<br/>total height 15.85 m"]
    NAC["Nacelles_CF6_80C2_Twin<br/>y +/-7.8, D 2.72, L 4.9"]

    FUSE --> DORS --> TANK
    FUSE --> WING --> NAC
    FUSE --> HS
    FUSE --> VS
```

Wing panel parameters (from the script):

| Section | Span | Root chord | Tip chord | LE sweep | Dihedral | Twist | t/c |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| XSec_1 inboard | 7.642 | 9.85 | 7.05 | 31.5 | 6.0 | 2.0 | 0.14 to 0.12 |
| XSec_2 outboard | 16.289 | 7.05 | 2.50 | 31.5 | 6.0 | -2.5 | 0.10 |
| XSec_3 winglet | 2.2 | 2.50 | 1.05 | 36.0 | 78.0 | 0.0 | 0.08 |

Dorsal fairing stations:

| Station | x (m, local) | Width | Height | Shape | n |
| --- | ---: | ---: | ---: | --- | ---: |
| D_0 | 0.0 | 0.70 | 0.20 | Ellipse | 2.0 |
| D_1 | 3.4 | 3.10 | 2.30 | SuperEllipse | 2.4 |
| D_2 | 8.2 | 3.30 | 2.56 | SuperEllipse | 2.6 |
| D_3 | 14.0 | 3.30 | 2.64 | SuperEllipse | 2.6 |
| D_4 | 19.8 | 3.30 | 2.56 | SuperEllipse | 2.6 |
| D_5 | 24.8 | 3.05 | 2.24 | SuperEllipse | 2.4 |
| D_6 | 28.6 | 0.65 | 0.16 | Ellipse | 2.0 |

(The `fairing_xsec.csv` table uses the same shape family at absolute x = 11.4 to 40.0 m with 6 interior stations; see `config/schema.md`.)

### 3.2 A300-600F: `APEX-LNG_A300-600F.vsp3` (dorsal spine)

```mermaid
flowchart TB
    FUSE["Fuselage_A300_600F<br/>L 54.08 m, circular D 5.64"]
    DORS["Dorsal_Conformal_Spine_Fairing<br/>X_Rel 11.2, L 28.6 m<br/>7 stations"]
    TANK["LNG_Vessel_AlLi2195_92mm_MLI<br/>POD, X 14.0, Z_Rel 2.82<br/>L 23.0 m, D 2.30 m"]
    WING["Main_Wing_A300_APEX_LNG<br/>X 18.8, Z -1.15<br/>winglet section span 2.20<br/>44.84 m clean to 45.75 m with winglets"]
    HS["Horizontal_Stabilizer_A300<br/>X 45.2, Z 1.15"]
    VS["Vertical_Stabilizer_A300<br/>X 42.4, Z 2.05"]
    NAC["Nacelles_CF6_80C2_Twin<br/>X 20.1, Z -2.15, L 4.90"]

    FUSE --> DORS --> TANK
    FUSE --> WING --> NAC
    FUSE --> HS
    FUSE --> VS
```

### 3.3 MD-11F: `APEX-LNG_MD-11F.vsp3` (twin internal tanks)

```mermaid
flowchart TB
    FUSE["Fuselage_MD11F_APEX_LNG<br/>L 61.62 m, circular D 6.02"]
    TANK["LNG_Vessels_Twin_Internal_AlLi2195<br/>POD, Sym XZ<br/>X 35.0 to 46.8, y +/-1.18, z 0.75<br/>L 11.8 m, D 2.15 m<br/>FineRatio 10.977"]
    WING["Main_Wing_MD11F_APEX_LNG<br/>X 21.8, Z -1.15<br/>3 sections incl. winglet, 51.98 m span"]
    HS["Horizontal_Stabilizer_MD11<br/>X 52.8, Z 1.05"]
    VS["Vertical_Stabilizer_MD11<br/>X 49.0, Z 2.25"]
    NW["Nacelles_CF6_80C2_Wing_Pair<br/>X 24.4, Z -2.15, L 4.90"]
    NT["Nacelle_CF6_80C2_Tail_No2<br/>X 49.6, Z 5.45, L 8.65"]

    FUSE --> TANK
    FUSE --> WING --> NW
    FUSE --> HS
    FUSE --> VS --> NT
```

Radial check noted in the script: tank reach is about 2.89 m, inside the 3.01 m fuselage radius.

---

## 4. Baseline-to-LNG delta summary

```mermaid
flowchart LR
    subgraph Added["Added in LNG"]
        A1["Dorsal spine fairing (767, A300)"]
        A2["Cryogenic vessel POD(s)"]
        A3["Winglet wing section (767, A300)"]
    end
    subgraph Changed["Changed in LNG"]
        C1["Nacelle length: 4.65 to 4.90 (767, A300, MD-11F wing pair)"]
        C2["MD-11F tail nacelle: L 8.40 to 8.65"]
        C3["767 fuselage tail station x 54.94 to 54.9"]
    end
    subgraph Same["Unchanged"]
        S1["Fuselage barrel and nose stations"]
        S2["Wing planform root and outboard panels"]
        S3["Stabilizer and engine layout"]
    end
```

| Aspect | Baseline | LNG | Source |
| --- | --- | --- | --- |
| Components | fuselage, wing, hstab, vstab, nacelle(s) | adds vessel(s); dorsal fairing on 767/A300 | builder scripts |
| 767 wing | no winglet (span 47.57) | blended winglet (span 48.51) | `build_boeing_767_300` vs `build_apex_lng` |
| A300 wing | 2 panels | adds `XSec_3` winglet (2.20) | `build_airbus_a300_600f` vs `build_apex_lng_a300_600f` |
| MD-11F wing | factory winglet already present | same | both MD-11F builders |
| Nacelle length | 4.65 (all three) | 4.90 | builder scripts |
| `CompGeom` S_wet (m2) | 1,510.48 / 1,480.53 / 1,874.39 | 1,601.15 / 1,568.39 / 1,879.37 | `models/README.md` |
| `LoDw` at 2 deg | 21.00 / 20.37 / 19.75 | 20.73 / 20.08 / 19.74 | `models/README.md` |

(Order in the metric rows: 767 / A300 / MD-11F.)

---

## 5. Cross-section station schema (config/)

```mermaid
erDiagram
    SPEC_JSON ||--o| FUSELAGE_XSEC_CSV : "same folder (767 only)"
    SPEC_JSON ||--o| FAIRING_XSEC_CSV : "same folder (767 only)"
    SPEC_JSON {
        string id
        string name
        string baseline_vsp3
        string lng_vsp3
        string baseline_script
        string lng_script
        string tank_architecture
        object published_macro_dims
        object vspaero_conditions
        object lng_vessel_in_vsp3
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

Validation rules enforced by [validate_configs.py](../scripts/validate_configs.py):

- `wingspan_clean_m` (or `wingspan_with_winglets_m`) is below `wingspan_adg_iv_limit_m` (52.12 m).
- `tail_height_m` is below 18.29 m.
- The four referenced `.vsp3` / `.vspscript` paths exist.
- `x_loc_m` is strictly increasing in both CSVs; fuselage widths and heights are positive.
- `full_super_height_m` equals `2 x height_above_crown_m` (tolerance 1e-3).

---

## 6. Sequence: building and analyzing one pair (767 example)

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant Make as Makefile / run_all.sh
    participant Val as validate_configs.py
    participant VSP as vspscript (OpenVSP)
    participant FS as models/ files
    participant Exp as export_aero_bundle.py
    participant Dist as dist/aero_bundle.json

    Dev->>Make: make run-vsp
    Make->>Val: validate config/*
    Val-->>Make: PASSED
    Make->>VSP: -script build_boeing_767_300.vspscript
    VSP->>VSP: ClearVSPModel, AddGeom x5, Update
    VSP->>FS: WriteVSPFile Boeing_767-300_Baseline.vsp3
    VSP-->>Make: CompGeom totals printed
    Make->>VSP: -script build_apex_lng.vspscript
    VSP->>VSP: AddGeom fuselage, dorsal, vessel, wing, tails, nacelles
    VSP->>FS: WriteVSPFile APEX-LNG_ADG_IV.vsp3
    VSP-->>Make: CompGeom totals printed
    Note over Make,VSP: repeated for A300 and MD-11F pairs
    Make->>Exp: python3 export_aero_bundle.py
    Exp->>FS: read CompGeom.csv, ParasiteBuildUp.csv, .polar
    Exp->>FS: read config/*/spec.json
    Exp->>Dist: write schema_version 1 bundle
    Dist-->>Dev: Swet, f, LoDw per clean and LNG
```
