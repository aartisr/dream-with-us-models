# OpenVSP model package

This directory contains six **native `.vsp3` conceptual models**: a clean airframe and an LNG conversion concept for each candidate in the [airframe downselect](../docs/ADG_IV_Baseline_Trade_Study_767_vs_A300_vs_MD11.md). These are project-built geometry, not OEM Boeing, Airbus, or McDonnell Douglas models.

| Candidate | Clean baseline | LNG concept | Tank arrangement in concept |
| --- | --- | --- | --- |
| Boeing 767-300F class | [`Boeing_767-300_Baseline.vsp3`](Boeing_767-300_Baseline.vsp3) | [`PCSSII-LNG_ADG_IV.vsp3`](PCSSII-LNG_ADG_IV.vsp3) | Dorsal spine; selected development baseline. |
| Airbus A300-600F class | [`Airbus_A300-600F_Baseline.vsp3`](Airbus_A300-600F_Baseline.vsp3) | [`PCSSII-LNG_A300-600F.vsp3`](PCSSII-LNG_A300-600F.vsp3) | Dorsal spine. |
| McDonnell Douglas MD-11F class | [`McDonnell_Douglas_MD-11F_Baseline.vsp3`](McDonnell_Douglas_MD-11F_Baseline.vsp3) | [`PCSSII-LNG_MD-11F.vsp3`](PCSSII-LNG_MD-11F.vsp3) | Twin internal aft tanks. |

The six matching `build_*.vspscript` files are the OpenVSP builders; `build_*_vsp.py` files provide Python-builder variants. The 767 concept also has an OBJ reference mesh and a 17-row station CSV. The CSV contains geometry stations and is **not** a `.vsp3` model. `run_openvsp.sh` builds the selected 767 concept when a compatible OpenVSP runtime is installed.

## Verified OpenVSP 3.57.1 `CompGeom`, `ParasiteBuildUp` & `VSPAERO` Comparison

All six `.vsp3` files were loaded and executed in **OpenVSP 3.57.1 (`vspscript` + `vspaero`, NOGRAPHICS Linux build)** (`NumTotalErrors = 0`). The raw outputs (`*_CompGeom.txt/.csv`, `*_ParasiteBuildUp.csv`, `*.polar`, `*.vspaero`, and `models/vspaero/*.log`) are archived directly in this directory and summarized in [`src/data/airframeVariants.ts`](../src/data/airframeVariants.ts) and [`docs/ADG_IV_Baseline_Trade_Study_767_vs_A300_vs_MD11.md`](../docs/ADG_IV_Baseline_Trade_Study_767_vs_A300_vs_MD11.md).

| Model | Clean / Concept | `CompGeom` $S_{wet}$ | Δ $S_{wet}$ | `CompGeom` Wet Vol | `ParasiteDrag` $f$ | $C_{D,0,\text{form}}$ | `VSPAERO` $L/D_w$ (M 0.80, 2°) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `Boeing_767-300_Baseline.vsp3` | Clean baseline | 1,510.48 m² | — | 1,048.60 m³ | 4.0319 m² | 0.01417 | 21.00 |
| `PCSSII-LNG_ADG_IV.vsp3` | **LNG (selected)** | 1,601.15 m² | +6.0% | 1,160.27 m³ | 4.2488 m² | 0.01452 | 20.73 |
| `Airbus_A300-600F_Baseline.vsp3` | Clean baseline | 1,480.53 m² | — | 1,137.30 m³ | 3.9140 m² | 0.01500 | 20.37 |
| `PCSSII-LNG_A300-600F.vsp3` | LNG (Alt. B) | 1,568.39 m² | +5.9% | 1,248.51 m³ | 4.1217 m² | 0.01540 | 20.08 |
| `McDonnell_Douglas_MD-11F_Baseline.vsp3` | Clean baseline | 1,874.39 m² | — | 1,500.45 m³ | 4.8569 m² | 0.01447 | 19.75 |
| `PCSSII-LNG_MD-11F.vsp3` | LNG (Alt. C) | 1,879.37 m² | +0.3% | 1,504.39 m³ | 4.8610 m² | 0.01448 | 19.74 |

**Methodological boundaries:**
- **`ParasiteDrag`** uses OpenVSP's flat-plate Compressible Schlichting skin friction + Hoerner form factor at cruise (`Mach 0.8001`, `11,278 m`, `236.1 m/s`) with `Q = 1.0` and zero excrescence allowance.
- **`VSPAERO`** runs thin-surface potential VLM (`Mach 0.80`, $\alpha = -2^\circ \text{ to } 10^\circ$, internal cryo vessels excluded via `SET_FIRST_USER`, 2–4 wake iterations). Because potential VLM does not model transonic wave drag or body-fairing interference (`Q > 1.0`), `PCSSII-LNG_ADG_IV`'s Trefftz-plane wake metric `LoDw = 20.73` is higher than the conservative `L/D = 18.04` used by [`physics.ts`](../src/lib/physics.ts) for mission range, and surface-integrated `CLo` on `PCSSII-LNG_ADG_IV` shows a body/fairing panel-seam offset (Trefftz wake `CLwtot/CDwtot/LoDw` is the clean comparison metric).
- Wetted area, form-factor $f$, and potential VLM sweeps do not by themselves establish structural adequacy, cargo volume available to ULDs, or airworthiness certification.

## Reproduce the geometry and analyses

Install OpenVSP 3.57.1 from the [official project](https://openvsp.org/) and run its `vspscript` executable from the repository root, for example:

```bash
vspscript -script models/build_boeing_767_300.vspscript
vspscript -script models/build_pcssii_lng.vspscript
vspscript -script models/build_airbus_a300_600f.vspscript
vspscript -script models/build_pcssii_lng_a300_600f.vspscript
vspscript -script models/build_mcdonnell_douglas_md11f.vspscript
vspscript -script models/build_pcssii_lng_md11f.vspscript
```

**Coordinate convention:** meters; `+X` aft from the nose, `+Y` starboard, `+Z` up. The 767 station CSV is in [`PCSSII-LNG_OpenVSP_XSec.csv`](PCSSII-LNG_OpenVSP_XSec.csv). The app's `/openvsp` tab can display all three concepts, but only the 767 design has live editable stations and a coupled mission solver; the alternative cards use stored comparison data.
