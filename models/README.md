# OpenVSP 3.57.1 Model Package

This directory holds the six **native `.vsp3` conceptual models**—one Clean Jet-A baseline and one **PCSSII-LNG** conversion concept for each candidate widebody freighter—along with their generated builder scripts and verified OpenVSP solver outputs. These are project-built parametric geometries sized to published airport-planning dimensions, not OEM Boeing, Airbus, or McDonnell Douglas CAD files.

| Candidate | Clean Baseline | LNG Concept | Tank Arrangement |
| --- | --- | --- | --- |
| **Boeing 767-300F** *(selected baseline)* | [`Boeing_767-300_Baseline.vsp3`](Boeing_767-300_Baseline.vsp3) | [`PCSSII-LNG_ADG_IV.vsp3`](PCSSII-LNG_ADG_IV.vsp3) | Dorsal conformal spine |
| **Airbus A300-600F** | [`Airbus_A300-600F_Baseline.vsp3`](Airbus_A300-600F_Baseline.vsp3) | [`PCSSII-LNG_A300-600F.vsp3`](PCSSII-LNG_A300-600F.vsp3) | Dorsal conformal spine |
| **McDonnell Douglas MD-11F** | [`McDonnell_Douglas_MD-11F_Baseline.vsp3`](McDonnell_Douglas_MD-11F_Baseline.vsp3) | [`PCSSII-LNG_MD-11F.vsp3`](PCSSII-LNG_MD-11F.vsp3) | Twin internal aft cylinders |

---

## Directory Structure (53 Files)

The archive includes the six `*_CompGeom.txt` logs, `PCSSII-LNG_OpenVSP_XSec.csv`, and the `export_openvsp_analyses.vspscript` and `run_vspaero.sh` helpers copied from the companion workbench. The six generated `.vspscript` builders remain owned by this repository's `config/` pipeline.

```text
models/
├── README.md                                         # Directory guide, summary metrics, and file inventory
├── _vsp_wrapper.py                                   # Shared CLI runner used by all 6 build_*_vsp.py entrypoints
│
├── # ─── Boeing 767-300F (Clean Baseline) ────────────────────────────────────
├── Boeing_767-300_Baseline.vsp3                      # OpenVSP 3.57.1 3D geometry model
├── Boeing_767-300_Baseline_CompGeom.csv              # CompGeom wetted area & volume per component
├── Boeing_767-300_Baseline_ParasiteBuildUp.csv       # Compressible Schlichting + Hoerner form-factor drag buildup
├── Boeing_767-300_Baseline.vspaero                   # VSPAERO vortex-lattice solver configuration deck
├── Boeing_767-300_Baseline.polar                     # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_boeing_767_300.vspscript                    # Generated OpenVSP AngelScript builder (from config/767-300f/)
├── build_boeing_767_300_vsp.py                       # Python API builder CLI wrapper
│
├── # ─── Boeing 767-300F (PCSSII-LNG Dorsal Spine — Selected Baseline) ──────
├── PCSSII-LNG_ADG_IV.vsp3                            # OpenVSP 3.57.1 3D geometry model
├── PCSSII-LNG_ADG_IV_CompGeom.csv                    # CompGeom wetted area & volume per component
├── PCSSII-LNG_ADG_IV_ParasiteBuildUp.csv             # Compressible Schlichting + Hoerner form-factor drag buildup
├── PCSSII-LNG_ADG_IV.vspaero                         # VSPAERO vortex-lattice solver configuration deck
├── PCSSII-LNG_ADG_IV.polar                           # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_pcssii_lng.vspscript                        # Generated OpenVSP AngelScript builder (from config/767-300f/)
├── build_pcssii_lng_vsp.py                           # Python API builder CLI wrapper
│
├── # ─── Airbus A300-600F (Clean Baseline) ───────────────────────────────────
├── Airbus_A300-600F_Baseline.vsp3                    # OpenVSP 3.57.1 3D geometry model
├── Airbus_A300-600F_Baseline_CompGeom.csv            # CompGeom wetted area & volume per component
├── Airbus_A300-600F_Baseline_ParasiteBuildUp.csv     # Compressible Schlichting + Hoerner form-factor drag buildup
├── Airbus_A300-600F_Baseline.vspaero                 # VSPAERO vortex-lattice solver configuration deck
├── Airbus_A300-600F_Baseline.polar                   # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_airbus_a300_600f.vspscript                  # Generated OpenVSP AngelScript builder (from config/a300-600f/)
├── build_airbus_a300_600f_vsp.py                     # Python API builder CLI wrapper
│
├── # ─── Airbus A300-600F (PCSSII-LNG Dorsal Spine) ──────────────────────────
├── PCSSII-LNG_A300-600F.vsp3                         # OpenVSP 3.57.1 3D geometry model
├── PCSSII-LNG_A300-600F_CompGeom.csv                 # CompGeom wetted area & volume per component
├── PCSSII-LNG_A300-600F_ParasiteBuildUp.csv          # Compressible Schlichting + Hoerner form-factor drag buildup
├── PCSSII-LNG_A300-600F.vspaero                      # VSPAERO vortex-lattice solver configuration deck
├── PCSSII-LNG_A300-600F.polar                        # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_pcssii_lng_a300_600f.vspscript              # Generated OpenVSP AngelScript builder (from config/a300-600f/)
├── build_pcssii_lng_a300_600f_vsp.py                 # Python API builder CLI wrapper
│
├── # ─── McDonnell Douglas MD-11F (Clean Baseline) ─────────────────────────
├── McDonnell_Douglas_MD-11F_Baseline.vsp3            # OpenVSP 3.57.1 3D geometry model
├── McDonnell_Douglas_MD-11F_Baseline_CompGeom.csv    # CompGeom wetted area & volume per component
├── McDonnell_Douglas_MD-11F_Baseline_ParasiteBuildUp.csv # Compressible Schlichting + Hoerner form-factor drag buildup
├── McDonnell_Douglas_MD-11F_Baseline.vspaero         # VSPAERO vortex-lattice solver configuration deck
├── McDonnell_Douglas_MD-11F_Baseline.polar           # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_mcdonnell_douglas_md11f.vspscript           # Generated OpenVSP AngelScript builder (from config/md-11f/)
├── build_mcdonnell_douglas_md11f_vsp.py              # Python API builder CLI wrapper
│
└── # ─── McDonnell Douglas MD-11F (PCSSII-LNG Internal Aft Tanks) ────────────
├── PCSSII-LNG_MD-11F.vsp3                            # OpenVSP 3.57.1 3D geometry model
├── PCSSII-LNG_MD-11F_CompGeom.csv                    # CompGeom wetted area & volume per component
├── PCSSII-LNG_MD-11F_ParasiteBuildUp.csv             # Compressible Schlichting + Hoerner form-factor drag buildup
├── PCSSII-LNG_MD-11F.vspaero                         # VSPAERO vortex-lattice solver configuration deck
├── PCSSII-LNG_MD-11F.polar                           # VSPAERO Mach 0.80 sweep results (-2° to +10° AoA)
├── build_pcssii_lng_md11f.vspscript                  # Generated OpenVSP AngelScript builder (from config/md-11f/)
└── build_pcssii_lng_md11f_vsp.py                     # Python API builder CLI wrapper
```

---

## Use of Each File Type

| File / Pattern | Count | What It Does & Who Consumes It |
| --- | :---: | --- |
| **`*.vsp3`** | 6 | Native OpenVSP 3.57.1 XML geometry files storing fuselages, wings, dorsal fairings, pods/nacelles, and cryogenic vessels. Opened in the OpenVSP desktop/CLI tools and parsed directly in the browser by the `/viewer` Three.js 3D CAD viewer (`src/utils/vsp3Parser.ts`). |
| **`*_CompGeom.csv`** | 6 | Surface intersection and geometry audit tables emitted by OpenVSP `ComputeCompGeom` (theoretical area, wetted area $S_{\text{wet}}$, theoretical volume, wetted volume per component). Parsed by `dwu_models/parsers/compgeom.py` into `aero_bundle.json`. |
| **`*_CompGeom.txt`** | 6 | Console geometry reports accompanying the six CSV tables. |
| **`*_ParasiteBuildUp.csv`** | 6 | Zero-lift skin-friction and form-factor parasite drag tables ($f$, $C_{D,0}$, Reynolds number, reference length) at Mach 0.8001, 11,278 m. Parsed by `dwu_models/parsers/parasite.py` into `aero_bundle.json`. |
| **`*.polar`** | 6 | Aerodynamic polar sweeps generated by `vspaero` across $\alpha = -2^\circ \text{ to } +10^\circ$ at Mach 0.80 ($C_L$, $C_{Di}$, $C_{D0}$, $C_{D,\text{tot}}$, $L/D_w$, $C_{M_y}$, Oswald efficiency $e$). Parsed by `dwu_models/parsers/polar.py` into `aero_bundle.json`. |
| **`*.vspaero`** | 6 | Solver input configuration decks specifying `Sref`, `Bref`, `Cref`, `X_cg`, `Mach`, `AoA`, `ReCref`, and wake parameters so `vspaero` sweeps can be re-executed reproducibly. |
| **`build_*.vspscript`** | 6 | Deterministic OpenVSP AngelScript files synthesized from [`../config/`](../config/) by `make sync-scripts` (never hand-edited). Executed by `vspscript -script <file>` to regenerate `.vsp3` geometry and `CompGeom` metrics. |
| **`build_*_vsp.py`** | 6 | Thin Python CLI entrypoints (`python3 models/<script>.py [--run-vspaero]`) preserved for direct script invocation; each delegates to `_vsp_wrapper.py`. |
| **`_vsp_wrapper.py`** | 1 | Shared helper imported by all six `build_*_vsp.py` scripts to load the matching airframe/variant from `config/` and invoke `AircraftModelBuilder` + `OpenVSPPythonBackend`. |
| **`PCSSII-LNG_OpenVSP_XSec.csv`** | 1 | Workbench station export for the selected 767 concept. |
| **`export_openvsp_analyses.vspscript`, `run_vspaero.sh`** | 2 | Rebuild geometry/drag reports and matched lifting-surface polars. The full runner checks both OpenVSP executables before changing artifacts. |
| **`README.md`** | 1 | This inventory, metric summary, and rebuild guide. |

---

## Verified OpenVSP 3.57.1 `CompGeom`, `ParasiteBuildUp` & `VSPAERO` Summary

The six archived model outputs were synchronized from the companion workbench's OpenVSP 3.57.1 archive and consolidated into [`../src/data/aero_bundle.json`](../src/data/aero_bundle.json). The local config regenerates the selected 767 at `1,598.41 m²` wetted area; full source-to-archive verification still requires a VSPAERO binary (see [`../docs/single-source-of-truth.md`](../docs/single-source-of-truth.md)):

| Model | Variant | `CompGeom` $S_{wet}$ | Δ $S_{wet}$ | `CompGeom` Wet Vol | `ParasiteBuildUp` $f$ | `VSPAERO` $L/D_w$ (M 0.80, 2°) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `Boeing_767-300_Baseline.vsp3` | Clean baseline | 1,510.48 m² | — | 1,048.60 m³ | 4.0319 m² | 21.37 |
| `PCSSII-LNG_ADG_IV.vsp3` | **LNG (selected)** | 1,598.41 m² | +5.82% | 1,156.20 m³ | 4.2452 m² | 22.00 |
| `Airbus_A300-600F_Baseline.vsp3` | Clean baseline | 1,480.53 m² | — | 1,137.30 m³ | 3.9140 m² | 20.99 |
| `PCSSII-LNG_A300-600F.vsp3` | LNG (Alt. B) | 1,568.39 m² | +5.93% | 1,248.51 m³ | 4.1217 m² | 21.48 |
| `McDonnell_Douglas_MD-11F_Baseline.vsp3` | Clean baseline | 1,874.39 m² | — | 1,500.45 m³ | 4.8569 m² | 21.71 |
| `PCSSII-LNG_MD-11F.vsp3` | LNG (Alt. C) | 1,879.37 m² | +0.27% | 1,504.39 m³ | 4.8610 m² | 21.71 |

---

## Reproducing & Rebuilding Models

```bash
# Sync .vspscript builders from config/, rebuild all 6 .vsp3 models via vspscript, and export aero_bundle.json
make run-vsp
```

Or run an individual builder with OpenVSP 3.57.1 on `PATH`:

```bash
vspscript -script models/build_pcssii_lng.vspscript
# or via the config-driven CLI:
python3 scripts/build_model.py --airframe 767-300f --variant lng --backend vspscript
```

**Coordinate convention:** meters; `+X` aft from the nose, `+Y` starboard wingtip, `+Z` up.
