# Single Source of Truth, Parameter Lineage & Assembly Reference

This document provides a line-by-line and parameter-by-parameter traceability reference for the **dream-with-us-models** repository. It explains:

1. **What constitutes the Single Source of Truth** (two-tier authority model).
2. **How every OpenVSP line and parameter is assembled** from declarative config into AngelScript (`.vspscript`), Python API calls, and `dist/aero_bundle.json`.
3. **Complete Baseline (`variants.clean`) lineage, assumptions, and outputs** across all three airframes.
4. **Complete PCSSII-LNG (`variants.lng`) lineage, deltas, and outputs** across all three airframes.
5. **Engineering assumptions, solver boundaries, cross-file divergences, and a determinism/randomization audit.**
6. **External & internal citations.**

> **Coordinate Convention (all files & axes):** SI meters; `+X` aft from the nose radome tip, `+Y` starboard, `+Z` up.
> **Provenance Disclaimer:** All six `.vsp3` files are **project-built parametric conceptual models** sized to publicly published outer-mold-line (OML) planning data. They are **not** official Boeing, Airbus, or McDonnell Douglas OEM CAD files.

---

## 1. Authority Model: What Is the Single Source of Truth?

The repository separates **parametric model definitions** from **archived OpenVSP solver outputs** into two strict tiers:

| Tier | Authoritative Files | Governed By | Generated / Downstream Artifacts |
| --- | --- | --- | --- |
| **Tier 1 — Geometry, Topology, Overrides & Constraints** | `config/<airframe-id>/spec.json`<br>`config/<airframe-id>/fuselage_xsec.csv`<br>`config/<airframe-id>/fairing_xsec.csv` | `dwu_models/config_loader.py`<br>`dwu_models/validators.py` | • `models/build_*.vspscript` (`make sync-scripts`)<br>• `models/build_*_vsp.py` (via `models/_vsp_wrapper.py`)<br>• In-memory `AirframeSpec` / `VariantGeometrySpec` |
| **Tier 2 — Archived OpenVSP 3.57.1 Numerical Outputs** | `models/*.vsp3`<br>`models/*_CompGeom.csv`<br>`models/*_ParasiteBuildUp.csv`<br>`models/*.polar`<br>`models/*.vspaero` | `dwu_models/parsers/`<br>`dwu_models/exporter.py` | • `dist/aero_bundle.json` (`make export`)<br>• Web Aero Explorer (`src/App.tsx`, `validateAeroBundle()`) |

### Superseded / Reference-Only Files

- **`models/PCSSII-LNG_OpenVSP_XSec.csv`**: Legacy 17-row combined 767 fuselage + dorsal fairing CSV retained for backwards reference. **Superseded by `config/767-300f/fuselage_xsec.csv` and `config/767-300f/fairing_xsec.csv`** because the legacy column `Height_m` mixed full fuselage height with fairing half-height above crown (`0.10..1.32 m`), whereas `fairing_xsec.csv` separates `height_above_crown_m` and `full_super_height_m = 2 × height_above_crown_m` (`FairingConsistencyRule`).
- **`models/PCSSII-LNG_ADG_IV_Reference.obj`**: Exported reference surface mesh of the 767-300F PCSSII-LNG model (`models/run_openvsp.sh:14`).
- **`models/build_*.vspscript`**: Derived code-generation artifacts (`AngelScriptEmitterBackend`); **never edit by hand**. Drift against `config/` fails CI immediately via `python3 scripts/sync_scripts.py --check`.

---

## 2. How Every Line and Parameter Is Assembled

### 2.1 Stage 1 — Repository Loading & Variant Inheritance (`dwu_models/config_loader.py`)

`ConfigLoader` (`dwu_models/config_loader.py:87-640`) turns declarative files under `config/` into immutable domain objects (`dwu_models/domain.py`):

1. **Dynamic Discovery (`discover_spec_paths`, line 115)**: Globs `config/*/spec.json` in sorted order so every airframe directory is discovered with zero hardcoded maps.
2. **CSV Cross-Section Loading (`_load_fuselage_csv`, line 197; `_load_fairing_csv`, line 245)**:
   - Reads `fuselage_xsec.csv` with required columns `station_id, x_loc_m, full_width_m, full_height_m, z_center_offset_m, shape_type, super_m` and forces `z_offset_mode = "length_normalized"` (line 224).
   - Reads `fairing_xsec.csv` (when present) for validation by `FairingConsistencyRule`.
3. **Deep-Merge Variant Resolution (`_resolve_variants`, line 294 & `_deep_merge`, line 34)**:
   - Copies top-level `geometry` (`fuselages`, `wings`, `pods`) and recursively deep-merges `variants.<variant_id>.geometry_overrides` (and optional per-variant `geometry`) on top.
   - Any component with `"enabled": false` is omitted (`lines 395, 518, 611`).
4. **Station Patching (`_resolve_stations`, lines 475–506)**:
   - Inline fairing definitions use `"stations": [...]` where `z_offset_mode` can be `"direct_fraction"` (see §2.3).
   - Base CSV stations can be patched per-variant using `"station_overrides"` keyed by `station_id` (used on `767-300f/variants.clean` to extend `XSec_8` from `48.00 → 48.04 m` and `XSec_9` from `54.90 → 54.94 m`).
5. **Wing Panel Extension & Pod Fineness Fallback**:
   - `_parse_wings` (lines 521–523) concatenates `sections + extra_sections` so variants can append winglets declaratively without duplicating inboard/outboard panels.
   - `_parse_pods` (lines 618–622) uses explicit `fine_ratio` if supplied, or computes `length_m / (diameter_m / 2.0)` automatically (OpenVSP defines pod `FineRatio` as length divided by **radius** $L / R$, not $L / D$).
6. **VSPAERO Reference Merge (lines 355–369)**:
   - Deep-merges `vspaero_conditions` with `variants.<id>.vspaero`, filling defaults (`mach = 0.80`, `altitude_m = 11278.0`, `vinf_m_s = 236.1`, `alpha_start_deg = -4.0`, `alpha_end_deg = 14.0`, `alpha_npts = 10`).

### 2.2 Stage 2 — Topological Component Scheduling (`dwu_models/builders/base.py`)

`AircraftModelBuilder.build_variant()` (`base.py:99-176`) guarantees parent geometry IDs always exist before child attachments regardless of JSON key order:

- Indexes every enabled fuselage, wing, and pod into `(name, parent_component, spec)`.
- Iteratively emits any component whose `parent_component` is empty/None (attached to root `""`) or already present in `handles`.
- Raises `GeometryBuildError` on duplicate component names (`line 128`) or cyclic/missing parent references (`line 151`).
- Transforms (`apply_transform_values`, lines 179–193) always emit `("X_Rel_Location", "XForm", x_m)` and `("Z_Rel_Location", "XForm", z_m)`, plus `Y_Rel_Location` and `X/Y/Z_Rel_Rotation` whenever `abs(val) > 1e-9`.

### 2.3 Stage 3 — Exact Line-by-Line OpenVSP Code Synthesis

Both `AngelScriptEmitterBackend` (`dwu_models/builders/angelscript_emitter.py`) and `OpenVSPPythonBackend` (`dwu_models/builders/openvsp_python.py`) issue identical OpenVSP 3.57.1 operations in exact order:

#### A. Header & Station Helper (`angelscript_emitter.py:57-98`)

1. Emits header banner + `void setFuseStation(...)` helper that maps `(x_pct, z_pct, width, height, shape_type, super_m, super_n)` onto `GetXSec(xsec_surf, idx)`:
   - Always sets `XLocPercent` and `ZLocPercent`.
   - `XS_POINT`: calls `ChangeXSecShape(..., XS_POINT)`.
   - `XS_SUPER_ELLIPSE`: calls `ChangeXSecShape(..., XS_SUPER_ELLIPSE)` and sets `Super_Width`, `Super_Height`, `Super_M`, `Super_N` (re-fetching `xsec = GetXSec(...)` because `ChangeXSecShape` replaces the XSec object handle).
   - `XS_ELLIPSE`: calls `ChangeXSecShape(..., XS_ELLIPSE)` and sets `Ellipse_Width`, `Ellipse_Height`.
2. In `main()`, emits `Print(...)` and `ClearVSPModel();`.

#### B. Fuselage & Fairing Assembly (`add_fuselage`, `angelscript_emitter.py:101-161` / `openvsp_python.py:42-90`)

For each `FuselageComponentSpec` (main fuselage or dorsal fairing):
1. `AddGeom("FUSELAGE", parent_arg)` → `SetGeomName(var, spec.name)` → `double <len> = spec.length_m;`
2. Emits `XForm` parameters (`X_Rel_Location`, `Z_Rel_Location`, etc.) when attached to a parent or having non-zero transform.
3. Sets `Length` (`"Design"` group) and fetches surface `GetXSecSurf(var, 0)`.
4. Inserts cross-sections until count equals `len(spec.stations)`: OpenVSP initializes a default fuselage with 5 stations (`0..4`), so `while (GetNumXSec(surf) < N) InsertXSec(var, 2, XS_SUPER_ELLIPSE);` expands it to `N = 10` (main fuselages) or `N = 7` (dorsal fairings).
5. Emits one `setFuseStation(...)` call per station:
   - `x_pct = st.x_loc_m / length_m` (fractional longitudinal coordinate $x / L \in [0, 1]$).
   - `z_pct`:
     - When `z_offset_mode == "length_normalized"` (all CSV-backed main fuselages): `z_center_offset_m / length_m` (OpenVSP `ZLocPercent` on `FUSELAGE` is normalized by fuselage `Length`).
     - When `z_offset_mode == "direct_fraction"` (inline dorsal fairings): emitted directly as the configured fraction (e.g., `0.005` × `28.6 m` = `+0.143 m` local camber lift along mid-fairing stations `D_1..D_5`).
   - Sets `super_n = resolved_super_n` (`super_n` if explicitly given, otherwise `super_m`).
6. Sets surface tessellation: `Tess_U = spec.tess_u` (`32` for main fuselage, `28` for fairing) and `Tess_W = spec.tess_w` (`28` for main fuselage, `24` for fairing) under group `"Shape"`.

#### C. Main Wing, HStab & VStab Assembly (`add_wing`, `angelscript_emitter.py:163-223` / `openvsp_python.py:92-138`)

For each `WingComponentSpec`:
1. `AddGeom("WING", parent_arg)` → `SetGeomName(var, spec.name)`.
2. Applies `XForm` (`X_Rel_Location`, `Z_Rel_Location`, and for vertical tails `X_Rel_Rotation = 90.0`).
3. Sets `Sym_Planar_Flag` (`"Sym"` group) to `SYM_XZ` (main wing & HStab) or `SYM_NONE` (VStab).
4. Inserts trapezoidal wing panels beyond the default single section: `InsertXSec(var, sec_idx, XS_FOUR_SERIES)` for `sec_idx = 1..N-1`.
5. Locks the OpenVSP section driver triad to `(SPAN, ROOTC, TIPC)` for every panel `1..N` via `SetDriverGroup(var, sec_idx, SPAN_WSECT_DRIVER, ROOTC_WSECT_DRIVER, TIPC_WSECT_DRIVER);`, followed by `Update();`.
6. For each section `sec_idx = 1..N` (`group = XSec_<sec_idx>`):
   - Sets `Span`, `Root_Chord`, `Tip_Chord`, `Sweep`, `Sweep_Location`, `Dihedral`, `Twist`.
   - On `sec_idx == 1` only, writes root airfoil parameters on `XSecCurve_0` (`Camber`, `ThickChord` when non-null).
   - Writes tip airfoil parameters on `XSecCurve_<sec_idx>` (`Camber`, `ThickChord` when non-null), followed by `Update();`.

#### D. Engine Nacelles & Cryogenic Vessel Pods (`add_pod`, `angelscript_emitter.py:225-247` / `openvsp_python.py:140-151`)

For each `PodComponentSpec`:
1. `AddGeom("POD", parent_arg)` → `SetGeomName(var, spec.name)`.
2. Applies `XForm` (`X_Rel_Location`, optional `Y_Rel_Location`, `Z_Rel_Location`).
3. Sets `Length` (`"Design"`), `FineRatio` (`"Design"`), and `Sym_Planar_Flag` (`SYM_XZ` for mirrored twin wing pods and MD-11F twin aft tanks; `SYM_NONE` for dorsal tank & MD-11F No. 2 tail nacelle).

#### E. Model Finalization & `CompGeom` (`finalize_model`, `angelscript_emitter.py:249-302`)

1. Calls `Update();` then `WriteVSPFile(out_vsp3_rel, SET_ALL);`.
2. Prints `WingGeom` summary telemetry (`TotalArea`, `TotalProjectedSpan` for main wing; `TotalArea` for HStab and VStab).
3. Executes `ComputeCompGeom(SET_ALL, false, 0);` and prints `Total_Wet_Area`, `Total_Theo_Area`, and `Total_Wet_Vol` from `FindLatestResultsID("Comp_Geom")`.

### 2.4 Stage 4 — Parsing & Atomic Bundle Export (`dwu_models/parsers/` & `exporter.py`)

`AeroBundleExporter.export()` (`dwu_models/exporter.py:73-92`) generates `dist/aero_bundle.json`:
1. Discovers all airframes and variants dynamically from `ConfigLoader`.
2. Parses `models/<model_prefix>_CompGeom.csv` (`dwu_models/parsers/compgeom.py`: reads `Name, Theo_Area, Wet_Area, Theo_Vol, Wet_Vol` rows until `Totals`, stopping before `Tag_Name`).
3. Parses `models/<model_prefix>_ParasiteBuildUp.csv` (`dwu_models/parsers/parasite.py`: reads flight conditions row after `Mach,`, component drag rows, and `Totals:` `f_m2` and `cd0_form`).
4. Parses `models/<model_prefix>.polar` (`dwu_models/parsers/polar.py`: locates the column header row containing `Beta`, `Mach`, `AoA`, asserts all 12 required columns exist, and parses each AoA sweep row).
5. Serializes JSON and performs an atomic write (`tempfile.mkstemp` inside `dist/` followed by `os.replace`) so `dist/aero_bundle.json` is never half-written.

---

## 3. Baseline Models (`variants.clean`)

All three baseline models represent unmodified widebody freighter platforms (no cryogenic vessels, no dorsal spine fairing, `L = 4.65 m` CF6-80C2 nacelles).

### 3.1 Boeing 767-300F Baseline (`767-300f` / `clean`)

- **Config Sources**: `config/767-300f/spec.json` (`lines 9–152`) + `config/767-300f/fuselage_xsec.csv` (`lines 1–11`)
- **Generated Builder**: `models/build_boeing_767_300.vspscript` (`172 lines`) via `make sync-scripts`
- **Archived Outputs**: `models/Boeing_767-300_Baseline.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Published vs. Parametric Geometry Lineage

| Component | Parameter / Value | Provenance Classification | Citation / Derivation |
| --- | --- | --- | --- |
| **Fuselage `Fuselage_767_300`** | `Length = 54.94 m`, barrel `5.03 m W × 5.41 m H` | **Published OEM macro** | Boeing 767 Freighter Airport Planning / FAA TCDS A1NM (`published_macro_dims`, `spec.json:9-17`). |
| **Baseline tail patch (`station_overrides`)** | `XSec_8: x = 48.04 m`, `XSec_9: x = 54.94 m` | **Published length alignment** | Overrides `fuselage_xsec.csv` (`48.00 / 54.90 m`) via `spec.json:138-143` so clean baseline matches exact `54.94 m` OEM length. |
| **Barrel shape (`XSec_3..7`)** | `SuperEllipse`, `super_m = super_n = 2.35`, `x = 10.40..41.20 m` | **Published macro + parametric** | Width/height published; super-ellipse exponent `2.35` models double-lobe freighter cross-section (`fuselage_xsec.csv:5-9`). |
| **Nose/tail taper (`XSec_0..2`, `XSec_8..9`)** | `x = 0.0..6.2 m` (`z_off = -0.45..-0.06`), `x = 48.04..54.94 m` (`z_off = +0.55..+1.05`) | **Conceptual parametric** | Nose droop & aft tail-cone upsweep shaped visually to match Boeing side profile (`source_type = conceptual_parametric`). |
| **Main Wing `Main_Wing_767_300`** | `X = 19.2, Z = -0.95`, `SYM_XZ`; inboard `span 7.642, C 9.85→7.05, Λ 31.5°`; outboard `span 16.274, C 7.05→2.50, Λ 31.5°`; `Γ 6.0°`, `θ +2.0° → -2.5°` | **Published span + parametric** | Projected span $= 2(7.642 + 16.274)\cos(6^\circ) = 47.57\text{ m}$ matches published `wingspan_clean_m = 47.57 m`; chords, NACA 4-series `Camber 0.02→0.015`, `t/c 0.14→0.12→0.10`, and Yehudi break (`7.642 m`) are conceptual (`spec.json:43-75`). |
| **HStab `Horizontal_Stabilizer_767`** | `X = 46.2, Z = 0.95`, `SYM_XZ`, `span = 9.401, C 4.90→1.85, Λ 31.5°, Γ 8.0°, t/c 0.10→0.09` | **Conceptual parametric** | Aligned to identical datum as `PCSSII-LNG_ADG_IV` for A/B comparison (`spec.json:76-95`). |
| **VStab `Vertical_Stabilizer_767`** | `X = 43.2, Z = 1.95, X_rot = 90°`, `SYM_NONE`, `span = 11.195, C 8.60→2.80, Λ 34.0°, t/c 0.11→0.09` | **Published tail height + parametric** | Sized to published `tail_height_m = 15.85 m` (`spec.json:15, 96-115`). |
| **Twin Wing Nacelles `Nacelles_CF6_80C2_Twin`** | Parent `Main_Wing_767_300`, `X = 20.5, Y = ±7.8, Z = -1.95`, `L = 4.65, D = 2.67, FR = 3.483`, `SYM_XZ` | **OEM fan dia + parametric** | Fan cowl diameter (~`2.67 m` class CF6-80C2) & streamlined OpenVSP `POD` fineness `3.483 ≈ 4.65 / 1.335` (`spec.json:118-127`). |

#### Archived Baseline 767 Solver Results (`models/Boeing_767-300_Baseline_*`)

- **`CompGeom`**: $S_{wet} = 1,510.48\text{ m}^2$ (Fuselage `733.33`, Wing `491.23`, Nacelles `61.48`, HStab `101.45`, VStab `122.99`), Wet Vol $= 1,048.60\text{ m}^3$.
- **`ParasiteBuildUp`** ($M=0.8001$, $h=11,278\text{ m}$, $V_\infty=236.1\text{ m/s}$, $S_{ref}=284.57\text{ m}^2$): $f = 4.0319\text{ m}^2$, $C_{D,0,\text{form}} = 0.01417$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.5082$, $C_{D,w} = 0.02417$, $L/D_w = 21.00$ (`20.9977`).

---

### 3.2 Airbus A300F4-600R Baseline (`a300-600f` / `clean`)

- **Config Sources**: `config/a300-600f/spec.json` (`lines 9–133`) + `config/a300-600f/fuselage_xsec.csv` (`lines 1–11`)
- **Generated Builder**: `models/build_airbus_a300_600f.vspscript` via `make sync-scripts`
- **Archived Outputs**: `models/Airbus_A300-600F_Baseline.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Published vs. Parametric Geometry Lineage

| Component | Parameter / Value | Provenance Classification | Citation / Derivation |
| --- | --- | --- | --- |
| **Fuselage `Fuselage_A300_600F`** | `Length = 54.08 m`, circular barrel `5.64 m × 5.64 m` (`XSec_3..7`, `Ellipse`, `x = 10.20..40.40 m`) | **Published OEM macro + parametric** | Airbus A300F4-600 Airport & Maintenance Planning Manual (Dec 2009) (`spec.json:14`, `fuselage_xsec.csv:5-9`). |
| **Nose/tail taper (`XSec_0..2`, `XSec_8..9`)** | `x = 0.0..6.1 m` (`z_off = -0.40..-0.05`), `x = 47.40..54.08 m` (`z_off = +0.60..+1.15`) | **Conceptual parametric** | Parametric nose radome and aft empennage taper (`fuselage_xsec.csv:2-4, 10-11`). |
| **Main Wing `Main_Wing_A300_600F`** | `X = 18.8, Z = -1.15`, `SYM_XZ`; inboard `span 7.431, C 9.80→6.95`; outboard `span 15.082, C 6.95→2.10`; `Λ 28.0° @ c/4`, `Γ 5.2°`, `θ +2.0° → -2.5°` | **Published span/ref + parametric** | Projected span $= 2(7.431 + 15.082)\cos(5.2^\circ) = 44.84\text{ m}$ and nominal $S_{ref} = 260.0\text{ m}^2$ match published OEM specs; airfoils `Camber 0.02→0.015`, `t/c 0.145→0.12→0.105` are parametric (`spec.json:10-11, 34-66`). |
| **HStab `Horizontal_Stabilizer_A300`** | `X = 45.2, Z = 1.15`, `span 8.175, C 4.65→1.75, Λ 30.0° @ c/4, Γ 6.0°, t/c 0.10→0.09` | **Conceptual parametric** | Sized proportionally for A300-600 tail arm (`spec.json:67-86`). |
| **VStab `Vertical_Stabilizer_A300`** | `X = 42.4, Z = 2.05, X_rot = 90°`, `span 11.67, C 8.80→2.95, Λ 34.0° @ c/4, t/c 0.11→0.09` | **Published tail height + parametric** | Sized to published `tail_height_m = 16.52 m` (`spec.json:12, 87-106`). |
| **Twin Wing Nacelles `Nacelles_CF6_80C2_Twin`** | `X = 20.1, Y = ±7.8, Z = -2.15`, `L = 4.65, D = 2.67, FR = 3.483`, `SYM_XZ` | **OEM fan dia + parametric** | Common CF6-80C2 baseline nacelle (`spec.json:108-119`). |

#### Archived Baseline A300 Solver Results (`models/Airbus_A300-600F_Baseline_*`)

- **`CompGeom`**: $S_{wet} = 1,480.53\text{ m}^2$ (Fuselage `771.18`, Wing `436.66`, Nacelles `61.48`, HStab `78.71`, VStab `132.49`), Wet Vol $= 1,137.30\text{ m}^3$.
- **`ParasiteBuildUp`** ($S_{ref}=260.96\text{ m}^2$): $f = 3.9140\text{ m}^2$, $C_{D,0,\text{form}} = 0.01500$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.5059$, $C_{D,w} = 0.02481$, $L/D_w = 20.37$ (`20.3667`).

---

### 3.3 McDonnell Douglas MD-11F Trijet Baseline (`md-11f` / `clean`)

- **Config Sources**: `config/md-11f/spec.json` (`lines 9–156`) + `config/md-11f/fuselage_xsec.csv` (`lines 1–11`)
- **Generated Builder**: `models/build_mcdonnell_douglas_md11f.vspscript` via `make sync-scripts`
- **Archived Outputs**: `models/McDonnell_Douglas_MD-11F_Baseline.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Published vs. Parametric Geometry Lineage

| Component | Parameter / Value | Provenance Classification | Citation / Derivation |
| --- | --- | --- | --- |
| **Fuselage `Fuselage_MD11F`** | `Length = 61.62 m`, circular barrel `6.02 m × 6.02 m` (`XSec_3..7`, `Ellipse`, `x = 11.40..46.80 m`) | **Published OEM macro + parametric** | Boeing MD-11F Freighter Airport Characteristics (`spec.json:16`, `fuselage_xsec.csv:5-9`). |
| **Main Wing `Main_Wing_MD11F`** | `X = 21.8, Z = -1.15`, `SYM_XZ`; inboard `8.446, C 10.65→7.45`; outboard `17.144, C 7.45→2.65`; factory winglet `2.60, C 2.65→1.10, Λ 38°, Γ 78°`; `Λ 35° @ c/4, Γ 6.0°` | **Published span/sweep/dihedral + parametric** | Projected span $= 2[(8.446+17.144)\cos(6^\circ) + 2.60\cos(78^\circ)] = 51.98\text{ m}$ vs published `51.97 m`; published `s_ref_m2 = 338.9`, `wing_sweep_c4_deg = 35.0`, `wing_dihedral_deg = 6.0`; t/c & camber parametric (`spec.json:10-14, 36-79`). |
| **HStab `Horizontal_Stabilizer_MD11`** | `X = 52.8, Z = 1.05`, `span 10.76, C 5.20→1.95, Λ 33.0° @ c/4, Γ 8.0°, t/c 0.10→0.09` | **Conceptual parametric** | MD-11F tail surface sizing (`spec.json:80-99`). |
| **VStab `Vertical_Stabilizer_MD11`** | `X = 49.0, Z = 2.25, X_rot = 90°`, `span 12.34, C 9.60→3.35, Λ 36.0° @ c/4, t/c 0.115→0.09` | **Published tail height + parametric** | Sized to published `tail_height_m = 17.93 m` (`spec.json:12, 100-119`). |
| **Wing Nacelles `Nacelles_CF6_80C2_Wing_Pair`** | `X = 24.4, Y = ±9.3, Z = -2.15`, `L = 4.65, D = 2.67, FR = 3.483`, `SYM_XZ` | **OEM fan dia + parametric** | Twin underwing CF6-80C2 pods (`spec.json:122-131`). |
| **Tail No. 2 Nacelle `Nacelle_CF6_80C2_Tail_No2`** | Parent `Vertical_Stabilizer_MD11`, `X = 49.6, Y = 0.0, Z = 5.45`, `L = 8.40, D = 2.67, FR = 6.292`, `SYM_NONE` | **Conceptual parametric** | Long S-duct / tail-mounted No. 2 nacelle mounted on VStab (`spec.json:132-141`). |

#### Archived Baseline MD-11F Solver Results (`models/McDonnell_Douglas_MD-11F_Baseline_*`)

- **`CompGeom`**: $S_{wet} = 1,874.39\text{ m}^2$ (Fuselage `944.82`, Wing `571.11`, Wing Nacelles `61.48`, HStab `121.74`, VStab `133.21`, Tail No. 2 `42.03`), Wet Vol $= 1,500.45\text{ m}^3$.
- **`ParasiteBuildUp`** ($S_{ref}=335.78\text{ m}^2$): $f = 4.8569\text{ m}^2$, $C_{D,0,\text{form}} = 0.01447$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.4737$, $C_{D,w} = 0.02397$, $L/D_w = 19.75$ (`19.7457`).

---

## 4. PCSSII-LNG Concept Models (`variants.lng`)

Each `variants.lng` configuration inherits the entire baseline `geometry` map from `spec.json` and applies only its explicit cryogenic integration deltas via `geometry_overrides`.

### 4.1 Boeing 767-300F PCSSII-LNG (`767-300f` / `lng` → `PCSSII-LNG_ADG_IV`)

- **Config Sources**: `config/767-300f/spec.json` (`lines 18–24, 153–288`), `config/767-300f/fuselage_xsec.csv`, `config/767-300f/fairing_xsec.csv`
- **Generated Builder**: `models/build_pcssii_lng.vspscript` (`215 lines`)
- **Archived Outputs**: `models/PCSSII-LNG_ADG_IV.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Baseline → LNG Delta & Provenance

| Delta Component | Baseline (`clean`) | LNG Concept (`lng`) | Rationale & Citation |
| --- | --- | --- | --- |
| **Fuselage name & length** | `Fuselage_767_300`, `L = 54.94 m` (`XSec_8 = 48.04, XSec_9 = 54.94`) | `Fuselage_ADG_IV`, `L = 54.90 m` (`XSec_8 = 48.00, XSec_9 = 54.90`) | `spec.json:159-163` preserves exact 1:1 station/length match with the archived `PCSSII-LNG_ADG_IV.vsp3`. |
| **Added Dorsal Fairing** | *(none)* | `Dorsal_Conformal_Spine_Fairing` (`parent = Fuselage_ADG_IV`, `X = 11.4, Z = 2.565 m`, `L = 28.6 m`, `Tess_U = 28, Tess_W = 24`, 7 stations `D_0..D_6`, `z_offset_mode = direct_fraction`) | Conceptual conformal fairing shrouding the dorsal tank (`spec.json:164-181`). Max width `3.30 m`, max full `Super_Height = 2.64 m` (`super_m = 2.6`). Note `Z_Rel = 2.565 m = 2.705 - 0.14 m` overlap into barrel crown (`spec.json:169` vs `fairing_xsec.csv`). |
| **Added Cryo Vessel Pod** | *(none)* | `LNG_Vessel_AlLi2195_92mm_MLI` (`parent = Dorsal_Conformal_Spine_Fairing`, `X = 14.2, Z = 2.71 m`, `L = 23.0, D = 2.30, FR = 20.0`, `SYM_NONE`) | Conceptual Al-Li 2195 tank + 92 mm MLI vessel (`spec.json:18-24, 263-272`). Note flagged consistency check (`line 23`) vs `27.6 m / 58 mm MLI` notebook prose. |
| **Main Wing + Winglet** | `Main_Wing_767_300` (2 panels, `outboard = 16.274 m`, span `47.57 m`) | `Main_Wing_ADG_IV` (outboard `16.289 m` + `extra_sections` winglet `span = 2.20, C 2.50→1.05, Λ 36°, Γ 78°, t/c 0.08`; span `48.51 m`) | Conceptual blended winglet keeping span well below `52.12 m` ADG IV limit (`spec.json:184-226`). |
| **HStab / VStab micro-delta** | `Horizontal_Stabilizer_767` (`span 9.401`), `Vertical_Stabilizer_767` (`span 11.195`) | `Horizontal_Stabilizer` (`span 9.391`), `Vertical_Stabilizer` (`span 11.200`) | Preserved mm-level differences (`-10 mm` HStab, `+5 mm` VStab) matching archived `.vsp3` (`spec.json:227-260`, `docs/components.md:78`). |
| **Wing Nacelles** | `L = 4.65 m, D = 2.67 m, FR = 3.483` | `L = 4.90 m, D = 2.72 m, FR = 3.603` (`parent = Main_Wing_ADG_IV`) | Conceptual dual-fuel / LNG engine nacelle growth (`spec.json:273-278`). |

#### Archived LNG 767 Solver Results (`models/PCSSII-LNG_ADG_IV_*`)

- **`CompGeom`**: $S_{wet} = 1,601.15\text{ m}^2$ (`+6.0%` vs clean: Fuselage `649.25`, Dorsal Fairing `156.02`, Cryo Vessel `0.00` wetted [`118.33` theo], Main Wing `505.84`, Nacelles `65.63`, HStab `101.34`, VStab `123.07`), Wet Vol $= 1,160.27\text{ m}^3$.
- **`ParasiteBuildUp`** ($S_{ref}=292.52\text{ m}^2$): $f = 4.2488\text{ m}^2$ (Fairing adds `0.3287 m²`, fuselage wetted occlusion reduces fuselage `f` from `1.4031` to `1.2424 m²`), $C_{D,0,\text{form}} = 0.01452$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.5027$, $C_{D,w} = 0.02423$, $L/D_w = 20.73$ (`20.7271`).

---

### 4.2 Airbus A300F4-600R PCSSII-LNG (`a300-600f` / `lng` → `PCSSII-LNG_A300-600F`)

- **Config Sources**: `config/a300-600f/spec.json` (`lines 134–203`), `config/a300-600f/fuselage_xsec.csv`, `config/a300-600f/fairing_xsec.csv`
- **Generated Builder**: `models/build_pcssii_lng_a300_600f.vspscript`
- **Archived Outputs**: `models/PCSSII-LNG_A300-600F.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Baseline → LNG Delta & Provenance

| Delta Component | Baseline (`clean`) | LNG Concept (`lng`) | Rationale & Citation |
| --- | --- | --- | --- |
| **Fuselage** | `Fuselage_A300_600F`, `L = 54.08 m` | Unchanged (`Fuselage_A300_600F`, `L = 54.08 m`) | Direct baseline fuselage reuse (`spec.json:24-31`). |
| **Added Dorsal Fairing** | *(none)* | `Dorsal_Conformal_Spine_Fairing` (`X = 11.2, Z = 2.68 m`, `L = 28.6 m`, 7 stations `D_0..D_6`, `z_offset_mode = direct_fraction`) | Same parametric 7-station fairing envelope as 767; `Z_Rel = 2.68 = 2.82 (crown_z_m) - 0.14 m` fillet blend (`spec.json:141-158`, `fairing_xsec.csv`). |
| **Added Cryo Vessel Pod** | *(none)* | `LNG_Vessel_AlLi2195_92mm_MLI` (`X = 14.0, Z = 2.82 m`, `L = 23.0, D = 2.30, FR = 20.0`, `SYM_NONE`) | Matches 767 vessel volume inside dorsal fairing (`spec.json:179-188`). |
| **Main Wing + Winglet** | `Main_Wing_A300_600F` (2 panels, `44.84 m`) | `Main_Wing_A300_PCSSII_LNG` (+ `extra_sections` winglet `span = 2.20, C 2.10→0.95, Λ 36°, Γ 78°, t/c 0.08`; span `45.75 / 45.76 m`) | Conceptual winglet upgrade (`spec.json:161-176`). |
| **Wing Nacelles** | `L = 4.65 m, D = 2.67 m, FR = 3.483` | `L = 4.90 m, D = 2.72 m, FR = 3.603` (`parent = Main_Wing_A300_PCSSII_LNG`) | Conceptual LNG nacelle growth (`spec.json:189-194`). |

#### Archived LNG A300 Solver Results (`models/PCSSII-LNG_A300-600F_*`)

- **`CompGeom`**: $S_{wet} = 1,568.39\text{ m}^2$ (`+5.9%` vs clean: Fuselage `686.97`, Dorsal Fairing `155.46`, Cryo Vessel `0.00` wetted [`118.33` theo], Main Wing `449.12`, Nacelles `65.63`, HStab `78.71`, VStab `132.49`), Wet Vol $= 1,248.51\text{ m}^3$.
- **`ParasiteBuildUp`** ($S_{ref}=267.67\text{ m}^2$): $f = 4.1217\text{ m}^2$, $C_{D,0,\text{form}} = 0.01540$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.4991$, $C_{D,w} = 0.02483$, $L/D_w = 20.08$ (`20.0757`).

---

### 4.3 MD-11F Trijet PCSSII-LNG (`md-11f` / `lng` → `PCSSII-LNG_MD-11F`)

- **Config Sources**: `config/md-11f/spec.json` (`lines 157–210`), `config/md-11f/fuselage_xsec.csv`
- **Generated Builder**: `models/build_pcssii_lng_md11f.vspscript`
- **Archived Outputs**: `models/PCSSII-LNG_MD-11F.{vsp3, vspaero, polar, _CompGeom.csv, _ParasiteBuildUp.csv}`

#### Baseline → LNG Delta & Provenance

| Delta Component | Baseline (`clean`) | LNG Concept (`lng`) | Rationale & Citation |
| --- | --- | --- | --- |
| **Fuselage / Wing rename** | `Fuselage_MD11F`, `Main_Wing_MD11F` | `Fuselage_MD11F_PCSSII_LNG`, `Main_Wing_MD11F_PCSSII_LNG` | Geometry identical (MD-11F already has factory winglets); parent references updated via `geometry_overrides` (`spec.json:163-178`). |
| **Added Twin Internal Aft Tanks** | *(none)* | `LNG_Vessels_Twin_Internal_AlLi2195` (`parent = Fuselage_MD11F_PCSSII_LNG`, `X = 35.0, Y = ±1.18, Z = 0.75 m`, `L = 11.8, D = 2.15, FR = 10.977`, `SYM_XZ`) | Twin aft lower/upper-deck internal vessels inside `6.02 m` barrel ($R = 3.01\text{ m}$); radial reach $\sqrt{1.18^2+0.75^2}+1.075 = 2.473\text{ m} \le 3.01\text{ m}$ verified by `PodGeometryRule` (`spec.json:181-190`). |
| **Wing Nacelles** | `L = 4.65 m, D = 2.67 m, FR = 3.483` | `L = 4.90 m, D = 2.72 m, FR = 3.603` | Conceptual dual-fuel nacelle growth (`spec.json:191-196`). |
| **Tail No. 2 Nacelle** | `L = 8.40 m, D = 2.67 m, FR = 6.292` | `L = 8.65 m, D = 2.72 m, FR = 6.360` | Conceptual aft No. 2 pod growth (`spec.json:197-201`). |

#### Archived LNG MD-11F Solver Results (`models/PCSSII-LNG_MD-11F_*`)

- **`CompGeom`**: $S_{wet} = 1,879.37\text{ m}^2$ (`+0.3%` vs clean — internal twin vessels have `0.00` wetted area [`57.30 × 2` theo], delta comes solely from nacelle growth and a slight VStab/No.2 intersection shift from `133.21 → 131.72 m²`), Wet Vol $= 1,504.39\text{ m}^3$.
- **`ParasiteBuildUp`** ($S_{ref}=335.78\text{ m}^2$): $f = 4.8610\text{ m}^2$, $C_{D,0,\text{form}} = 0.01448$.
- **`VSPAERO` (M 0.80, 2° AoA, `.polar` line 6)**: $C_{L,w} = 0.4844$, $C_{D,w} = 0.02396$, $L/D_w = 19.74$ (`19.7397`).

---

## 5. Assumptions, Solver Boundaries, Cross-File Divergences & Randomization Audit

### 5.1 Geometric & Aerodynamic Modeling Assumptions

1. **Non-OEM Conceptual Fidelity**: Airfoil sections use NACA 4-series approximations (`XS_FOUR_SERIES` with parabolic `Camber` and `ThickChord`) rather than proprietary supercritical OEM coordinates. Fuselage nose radomes (`XSec_0..2`) and empennage tail cones (`XSec_8..9`) are parametric approximations anchored to published overall length and constant-barrel dimensions.
2. **Pod Fineness Ratio ($L / R$)**: OpenVSP `POD` components define `FineRatio = Length / Radius = Length / (Diameter / 2)`. All pod diameters (`2.30 m` tank, `2.67 m` / `2.72 m` nacelles, `2.15 m` MD-11F twin tanks) are encoded through `FineRatio`.
3. **Cruise Flight Point**: All `ParasiteBuildUp` runs evaluate Mach `0.800143` at `11,278 m` (`37,000 ft`), $V_\infty = 236.1\text{ m/s}$, $\rho = 0.348303\text{ kg/m}^3$, `-69.7 °F`.
4. **Zero Excrescence & Unity Interference (`Q = 1.0`)**: Every row in all six `*_ParasiteBuildUp.csv` files uses Compressible Schlichting turbulent skin friction (`% Lam = 0.00`), Hoerner form factor, `Q (Interference Factor) = 1.000000`, and `Excrescence Sub-Total = 0.000000`. Real-world body-to-fairing interference and doors/antennas are therefore **excluded** from OpenVSP $C_{D,0,\text{form}}$.
5. **Internal Vessel Wetted Area = 0**: `LNG_Vessel_AlLi2195_92mm_MLI` (enclosed inside dorsal fairings on 767 & A300) and `LNG_Vessels_Twin_Internal_AlLi2195` (enclosed inside the MD-11F barrel) contribute `Theo_Area > 0` in `CompGeom` while yielding `Wet_Area = 0.000` and `f = 0.000` in external aerodynamic drag buildup.
6. **VSPAERO Thin-Surface Potential VLM**: Archived `.polar` files (`Mach = 0.80`, `Beta = 0`, `AoA = -2..10°`, `NumWakeNodes = 8`, `WakeIters = 3` or `4`, internal tanks excluded via `SET_FIRST_USER`) omit transonic wave drag and viscous boundary-layer separation. On dorsal-spine models (`PCSSII-LNG_ADG_IV`), Trefftz-plane wake metrics (`CLwtot`, `CDwtot`, `LoDw`) avoid a surface-integrated body/fairing panel-seam offset present in `CLo` (`models/README.md:28`).

### 5.2 Documented Cross-File Divergences (Explicitly Preserved)

The audit of `config/` vs `models/` identifies three intentional preservation notes so 1:1 reproduction of the archived `.vsp3` / `.polar` files is never silently altered:

1. **`spec.json` `vspaero` vs. Archived `models/*.vspaero` Reference Values**:
   | Model | `spec.json` `vspaero` (`sref / bref / cref / xcg`) | Archived `models/*.vspaero` (`Sref / Bref / Cref / X_cg / ReCref / WakeIters`) |
   | --- | --- | --- |
   | **767 Clean** | `283.3 / 47.57 / 6.35 / 24.61` | `284.57 / 47.57 / 6.35 / 24.40 / 36.5e6 / 4` |
   | **767 LNG** | `283.3 / 47.60 / 6.35 / 24.61` | `292.52 / 48.51 / 6.35 / 24.40 / 36.5e6 / 3` |
   | **A300 Clean** | `260.0 / 44.84 / 6.60 / 24.20` | `260.96 / 44.84 / 6.20 / 24.20 / 35.5e6 / 3` |
   | **A300 LNG** | `260.0 / 45.75 / 6.60 / 24.20` | `267.67 / 45.76 / 6.18 / 24.20 / 35.5e6 / 3` |
   | **MD-11F Clean** | `335.8 / 51.97 / 7.10 / 27.90` | `335.78 / 51.98 / 6.95 / 27.90 / 39.9e6 / 3` |
   | **MD-11F LNG** | `335.8 / 51.98 / 7.10 / 27.90` | `335.78 / 51.98 / 6.95 / 27.90 / 39.9e6 / 3` |
   *(Note: `.vspaero` also records default `Vinf = 100` & sea-level `Rho = 0.002377` sl/ft³ alongside cruise `Mach = 0.80` & `ReCref`, because OpenVSP thin-surface VLM nondimensionalizes coefficients by `Mach`, `Sref`, `Cref`, `Bref`, and `ReCref` rather than `Vinf`.)*
2. **AoA Sweep Metadata vs. Python API Defaults**: `spec.json` declares `vspaero_conditions.aoa_deg = [-2, 0, 2, 4, 6, 8, 10]` (matching the 7 rows in every archived `models/*.polar`), whereas `VSPAeroReferenceSpec` (`config_loader.py:362-364`) provides `-4.0..14.0` (`10` pts) fallback parameters when `scripts/build_model.py --run-vspaero` invokes OpenVSP's Python `VSPAEROSweep` analysis directly.
3. **767 Fairing Prose & Crown Offset**: `config/767-300f/spec.json:18-24` explicitly flags the `28.6 m fairing / 92 mm MLI` model against `27.6 m / 58 mm MLI` downstream notebook prose, and preserves `Z_Rel_Location = 2.565 m` (`5.41/2 - 0.14 m` fillet blend) while `config/767-300f/fairing_xsec.csv` documents the geometric `crown_z_m = 2.705 m` datum and global aircraft `x_loc_m = 11.4..40.0 m`.

### 5.3 Randomization & Determinism Audit

A repository-wide audit across `dwu_models/`, `scripts/`, `src/`, `config/`, and `models/` confirms **zero randomization anywhere in the codebase**:

- **Zero PRNG or stochastic sampling**: No `random`, `numpy.random`, `Math.random()`, Monte Carlo jitter, or random seeds exist in geometry generation, validation, script emission, parsing, or the React Aero Explorer.
- **Byte-for-byte deterministic geometry synthesis**: `AngelScriptEmitterBackend` (`make sync-scripts` / `make check-sync`) emits identical `.vspscript` files on every run; unit tests (`tests/test_builders.py`) enforce exact byte-for-byte equality between `config/` and all six committed `models/build_*.vspscript` files.
- **Deterministic numerical outputs**: `CompGeom`, `ParasiteBuildUp`, and `VSPAERO` are deterministic geometric and potential-flow solvers; `AeroBundleExporter` (`dist/aero_bundle.json`) varies across invocations only in the UTC ISO-8601 `generated_at` metadata field (`dwu_models/exporter.py:67`).

---

## 6. Citations Index

### External Aircraft & Regulatory Sources
1. **Boeing Commercial Airplanes**, *767 Airplane Characteristics for Airport Planning* & **FAA Type Certificate Data Sheet A1NM** — 767-300F fuselage length (`54.94 m`), fuselage width/height (`5.03 × 5.41 m`), wingspan (`47.57 m`), vertical tail height (`15.85 m`) (`config/767-300f/spec.json:16`).
2. **Airbus S.A.S.**, *A300F4-600 Aircraft Characteristics: Airport and Maintenance Planning* (Dec 2009) — fuselage length (`54.08 m`), circular diameter (`5.64 m`), clean wingspan (`44.84 m`), $S_{ref}$ (`260.0 m²`), tail height (`16.52 m`) (`config/a300-600f/spec.json:14`).
3. **Boeing / McDonnell Douglas**, *MD-11F Freighter Airport Characteristics & Performance Summary* — fuselage length (`61.62 m`), circular diameter (`6.02 m`), span with winglets (`51.97 m`), $S_{ref}$ (`338.9 m²`), quarter-chord sweep (`35.0°`), dihedral (`6.0°`), tail height (`17.93 m`) (`config/md-11f/spec.json:16`).
4. **Federal Aviation Administration (FAA)**, *AC 150/5300-13B Airport Design* — Airplane Design Group IV (ADG IV) limits: wingspan `< 52.12 m` (`171 ft`) and tail height `< 18.29 m` (`60 ft`) (`dwu_models/validators.py:32-86`).
5. **OpenVSP 3.57.1**, NASA Langley Research Center (`openvsp.org`) — `FUSELAGE`, `WING`, `POD`, `ComputeCompGeom`, `ParasiteBuildUp` (Compressible Schlichting + Hoerner FF), and `VSPAERO` thin-surface VLM (`models/README.md:13-29`).

### Primary Repository Implementation Files
- `config/{767-300f,a300-600f,md-11f}/spec.json` & `*.csv` — Authoritative parametric specifications and cross-section stations.
- `config/schema.md` — Formal JSON & CSV schema contract.
- `dwu_models/config_loader.py`, `domain.py`, `errors.py`, `validators.py` — Loader, domain objects, error types, and 6-rule validation chain.
- `dwu_models/builders/{base.py, angelscript_emitter.py, openvsp_python.py}` — Topological scheduler and deterministic code/API emitters.
- `dwu_models/parsers/{compgeom.py, parasite.py, polar.py}` & `dwu_models/exporter.py` — Result parsers and atomic bundle writer.
- `models/*.{vspscript, vsp3, vspaero, polar}` & `models/*_{CompGeom, ParasiteBuildUp}.csv` — Generated builders and archived OpenVSP 3.57.1 results.
