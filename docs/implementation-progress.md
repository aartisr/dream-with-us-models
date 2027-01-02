# OpenVSP Studio — Implementation Progress Report

**Roadmap Reference:** [`docs/roadmap-world-class-features.md`](./roadmap-world-class-features.md)
**Last Updated:** 2027-01-02

---

## Overall Status

| Sprint | Scope | Status | Verification |
|---|---|---|---|
| **Baseline** | Generic `.vsp3` upload, client-side analyzer, OpenVSP 3.57.1 Hoerner calibration, 3-zone header | **Completed** | `compile_applet` · `lint_applet` · 17 Python tests passing |
| **Sprint 1** | Phase 2A (Certification Rule Packs & 3D Gate Cage) · Phase 2B (3D Ghost Diff Overlay) · Phase 2C (3-View Orthographic SVG Blueprint + PNG Snapshot) | **Completed** | `compile_applet` · `lint_applet` passing |
| **Sprint 2** | Phase 1A (Spanwise Lifting-Line) · Phase 1B (Drag Decomposition & Breguet Range) · Phase 1C (Solver Residual Audit) | **Completed** | `compile_applet` · `lint_applet` passing (fixed `pureEst.variant` typing) |
| **Sprint 3** | Phase 3A (Mass/CG/Static Margin) · Phase 3B (Fineness Sweet-Spot Optimizer) · Phase 3C (Pareto Trade-Study Matrix) | **Completed** | `compile_applet` · `lint_applet` passing |
| **Sprint 4** | Phase 4A (What-If `.vsp3` Mutator & Export) · Phase 4B (±5% Sensitivity Tornado) · Phase 5A (Design Review PDF Report) · Phase 5B (CSV & Workspace Bundle Export) | **Completed** | `compile_applet` · `lint_applet` passing |
| **Final Round** | Workspace `.json` import · Shareable Explorer URL state · Custom Box rule pack · 3D Split-Plane Wipe · Clean vs. LNG mission delta · Payload-Range Envelope · Korn `M_dd` wave-drag check · Auto `.vspscript` runner · Snapshot in PDF · Glossary + TS unit tests | **Completed** | `compile_applet` · `lint_applet` · 10 TS tests · 17 Python tests passing |
| **Repo Sync Audit** | Verified 37/37 model & solver artifacts vs. `aartisr/dream-with-us` (`515b086`); fixed 3 `_PCSSII_LNG` → `_APEX_LNG` geom names in specs & regenerated `.vspscript`s | **Completed** | `make validate` (0 warnings) · `make check-sync` · 17 Python tests passing |
| **Expansion Round** | SI ↔ IMP unit toggle · `.vsp3` Health Linter · Batch upload UX · Drag Waterfall · Trim Drag estimator · CG Potato Chart · V-n Flight Envelope · Cryo Thermal/MLI budget · 3D Surface Metric Heatmaps · What-If Undo/Redo + Checkpoints · `Attach Results` / `OpenVSP-Verified` badge · CAD-to-solver drift check | **Completed** | `compile_applet` · `lint_applet` · 18 TS tests · 17 Python tests passing |

---

## Detailed Feature Log

### Baseline (Completed)
- **Global `.vsp3` Upload & Library (`src/context/ModelLibraryContext.tsx`, `src/components/GlobalUploadModal.tsx`)**
  - Accessible globally via header `Upload .vsp3` CTA and window-wide drag-and-drop overlay.
  - Supports optional OpenVSP `_CompGeom.csv`, `_ParasiteBuildUp.csv`, and `.polar` sidecar file overlays.
  - Graceful `localStorage` persistence for uploaded `.vsp3` XML models under quota limits.
- **Generic Browser Physics Engine (`src/utils/vsp3Analyzer.ts`)**
  - Supports `Fuselage`, `Stack`, `Wing`, `Pod`, `Ellipsoid`, `Prop`, and bbox-fallback geoms.
  - Calibrated to OpenVSP 3.57.1 Hoerner form factor equations (`1 + 1.5/FR^1.5 + 7/FR^3` body, `1 + 2(t/c) + 60(t/c)^4` airfoil) and mirrored `symPlanarXZ` pod accounting.
  - Verified duplicate component key safety (`${c.name}-${idx}`) for symmetric OpenVSP rows such as `Nacelles_CF6_80C2_Twin`.
- **Streamlined UI (`HeaderBar.tsx`, `AeroExplorerPage.tsx`, `Vsp3ViewerPage.tsx`)**
  - Strict 3-zone header, 4 headline KPIs, single primary analytical card (`Polar` / `Geometry` / `Drag Buildup` / `Envelope`), horizontal `DragShareChart`, and per-part 3D selection metrics for both built-in and uploaded models.

### Sprint 1 — Spatial Visualization & Blueprints (Completed)
- **2A. Certification Rule Packs & 3D Gate Cage Overlay**
  - Modules: `src/utils/certificationRules.ts`, `src/three/gateCageOverlay.ts`
  - Includes FAA ADG III–VI and ICAO Code C–E envelopes with axis-level pass/fail clearance checks.
  - Axis-colored 3D wireframe cage (emerald pass / red breached axis) rendered cleanly in `Vsp3ViewportEngine`.
- **2B. 3D Side-by-Side Ghost Diff Overlay**
  - Extended `src/three/vsp3Scene.ts` and `src/components/Vsp3ViewerCanvas.tsx` with translucent wireframe overlay, nose/center datum alignment, delta readout (`ΔL / ΔSpan / ΔH`), and zero camera reset on toggle.
  - Supports LNG vs. Clean one-click overlay for built-in models and cross-model comparison for uploaded `.vsp3` files.
- **2C. Dimensioned 3-View Engineering Blueprint (SVG + PNG) & WebGL Snapshot**
  - Modules: `src/utils/blueprintProjector.ts`, `src/components/BlueprintView.tsx`
  - Orthographic Top, Side, and Front vector projection directly from parsed `.vsp3` geometry, with overall `L × b × H` dimension lines, optional active rule-pack dashed envelope, monochrome/classic blueprint modes, SVG download, and 2× PNG export.
  - Added synchronous PNG snapshot capture directly inside the 3D Viewer dock.

### Sprint 2 — Core Physics Depth & Scientific Credibility (Completed)
- **1A. Live Spanwise Lift & Induced-Drag Distribution**
  - Modules: `src/utils/spanwiseAero.ts`, `src/components/SpanwiseChart.tsx`
  - Classical Prandtl lifting-line symmetric Fourier collocation (`M=18`) with compressibility-adjusted lift slope, local `Cl(y)`, ideal elliptic curve overlay, Oswald `e`, winglet effective AR heuristic, interactive AoA slider, and stall-onset station indicator.
- **1B. Drag Polar Decomposition & Breguet Range / Fuel-Burn Estimator**
  - Modules: `src/utils/missionPerf.ts`, `src/components/DragBucketChart.tsx`, `src/components/MissionRangePanel.tsx`
  - Stacked drag decomposition (Skin Friction, Form/Pressure, Lift-Induced) in drag counts inside `Drag` tab.
  - Editable Breguet jet range, endurance, fuel mass, and CO₂/trip calculator with `Jet-A1`, `LNG`, `SAF 50/50`, and `LH₂` presets.
- **1C. Solver Verification & Residual Audit**
  - Modules: `src/utils/solverResiduals.ts`, `src/components/ResidualAuditTable.tsx`
  - Compares browser physics estimator directly against attached OpenVSP CSVs or committed archive datasets, safely aggregating duplicate symmetric names and flagging `>15%` differences.

### Sprint 3 — Systems Engineering, Optimization & Trade Studies (Completed)
- **3A. Mass, CG, Tail Volume & Static Stability Estimator**
  - Modules: `src/utils/stabilityAnalyzer.ts`, `src/components/StabilityPanel.tsx`
  - Conceptual Class-I mass buildup with aircraft class presets (`Widebody Freighter`, `Narrowbody Airliner`, `Regional Turboprop`, `UAV / Glider`), Raymer tail volume coefficients (`Vh`, `Vv`), Neutral Point, Static Margin, interactive fuel/payload/station sliders, and horizontal fuselage balance bar inside `Envelope → Stability`.
- **3B. Geometry Fineness & Sweet-Spot Optimizer**
  - Modules: `src/utils/geometryOptimizer.ts`, `src/components/SweetSpotPanel.tsx`
  - Deterministic benchmark range tracks (`L/D` fineness, `AR`, taper `λ`, `t/c`, `Swet/Sref`, `Vh`, `Vv`) plus up to 5 ranked engineering observations inside `Envelope → Sweet Spots`.
- **3C. Multi-Model Trade-Study Matrix & Pareto Frontier**
  - Modules: `src/utils/paretoAnalyzer.ts`, `src/components/TradeStudyModal.tsx`
  - Triggered from `Compare All` in Explorer model strip; interactive X/Y axis pickers, exact Pareto dominance frontier SVG scatter plot, clickable points, sortable matrix table, and CSV export.

### Sprint 4 — Interactive Design Studio, Sensitivity & Publication Exports (Completed)
- **4A. Live "What-If" Geometry Studio & `.vsp3` Export**
  - Modules: `src/utils/vsp3Mutator.ts`, `src/components/WhatIfDrawer.tsx`
  - Live parametric sliders inside 3D Viewer (`Span`, `Sweep`, `Thickness`, `Taper`, `Fuselage L/W`, `Fairing/Tank`, `Nacelle/Pod`) with real-time `ΔSwet / Δf / ΔPeak L/D` and gate pass/fail feedback.
  - Surgical DOM XML round-trip mutation (`mutateVsp3Xml`) to preserve untouched tags, `Save Variant` into the global library, and `Download Modified .vsp3`.
- **4B. Automated ±5% Sensitivity Tornado Chart**
  - Modules: `src/utils/sensitivityAnalyzer.ts`, `src/components/SensitivityTornadoChart.tsx`
  - Central OAT perturbation (`±5%` / `±2°`) ranking top drivers of `Peak L/D`, `Parasite Drag f`, `CD0`, and `Swet` inside `Drag → Sensitivity`.
- **5A. One-Click Design Review Report (Print / PDF)**
  - Module: `src/components/DesignReviewReport.tsx`
  - Clean 2-page A4/Letter `@media print` executive packet triggered via `Report PDF` button in Explorer, including headline KPIs, rule-pack compliance, native vector `BlueprintView`, sweet-spot recommendations, and component parasite drag appendix.
- **5B. Structured CSV & Portable Workspace Bundle Export**
  - Module: `src/utils/workspaceCodec.ts`
  - Unified `Export…` dropdown in Explorer offering `Analysis JSON`, `CompGeom CSV`, `Parasite Drag CSV`, `Polar CSV`, and `Workspace Bundle (.json)`.

### Final Round — Polish Gaps & 3 High-Value Additions (Completed)
- **Workspace `.json` Import UI (`GlobalUploadModal.tsx`, `ModelLibraryContext.tsx`, `AeroExplorerPage.tsx`)**: Round-trip import of exported Workspace Bundle `.json` files via global modal or Explorer `Export…` menu.
- **Full Shareable Explorer URL Sync (`AeroExplorerPage.tsx`, `src/router.tsx`)**: Syncs `airframe`, `tab`, `variant`, `rulePack`, `condition`, and `compare` in validated route search params.
- **Editable `Custom Box` Rule Pack (`certificationRules.ts`, `Vsp3ViewerPage.tsx`, `AeroExplorerPage.tsx`)**: User-defined `span × length × height` envelope rendered live in the 3D Gate Cage, Blueprint, and Envelope pass/fail checks.
- **3D Split-Plane Wipe (`vsp3Scene.ts`, `Vsp3ViewerCanvas.tsx`, `Vsp3ViewerPage.tsx`)**: Longitudinal `Ghost` / `Wipe` toggle with clipping-plane slider for A/B airframe comparisons.
- **Cached 3D Snapshot in PDF Report (`DesignReviewReport.tsx`, `ModelLibraryContext.tsx`)**: Automatically embeds the latest 3D Viewer PNG snapshot on Page 1 of the printed Design Review packet.
- **Clean vs. LNG Mission Delta & Payload-Range Envelope (`missionPerf.ts`, `MissionRangePanel.tsx`)**: Adds 4-corner commercial Payload-Range SVG chart (`Max Payload`, `Harmonic`, `Max Fuel`, `Ferry`) and paired Clean vs. LNG range / CO₂/t·km comparison strip.
- **Korn Equation Transonic `M_dd` Screening Check (`transonicAero.ts`, `MissionRangePanel.tsx`)**: Computes `M_dd`, `M_crit`, margin to drag divergence, and Lock 4th-power wave-drag onset counts with `κA` airfoil technology presets (explicitly tagged as an empirical screening estimate).
- **Auto-Generated OpenVSP `.vspscript` Runner (`vspscriptGenerator.ts`, `AeroExplorerPage.tsx`)**: One-click export of a runnable OpenVSP 3.57.x AngelScript (`CompGeom` + `ParasiteDrag` + `VSPAEROSweep`) for any loaded or modified `.vsp3`.
- **Plain-English Glossary Expansion (`src/data/metricGlossary.ts`)**: Added 9 entries covering `spanwise_load`, `oswald_e`, `breguet_range`, `payload_range`, `drag_divergence_mdd`, `static_margin`, `tail_volume`, `pareto_frontier`, and `residual_audit`.
- **TypeScript Physics Unit Test Suite (`tests/ts/physics.test.ts`)**: 10 zero-dependency `node:test` assertions covering lifting-line, Breguet, Payload-Range, Korn `M_dd`, residual duplicate aggregation, rule-pack boundaries/custom dims, static margin shift, Pareto dominance, and `.vspscript` output.

### Repo Sync Audit (`aartisr/dream-with-us` @ `515b086`) (Completed)
- **37/37 Artifact Parity**: Confirmed byte-for-byte parity across `.vsp3`, `.csv`, `.txt`, `.polar`, `.vspaero`, and `PCSSII-LNG_OpenVSP_XSec.csv` files; confirmed `src/data/aero_bundle.json` and `dist/aero_bundle.json` match identically.
- **Geom Name Alignment**: Updated 3 mismatched `_PCSSII_LNG` names to `_APEX_LNG` in `config/a300-600f/spec.json` (`Main_Wing_A300_APEX_LNG`) and `config/md-11f/spec.json` (`Fuselage_MD11F_APEX_LNG`, `Main_Wing_MD11F_APEX_LNG`), then regenerated `models/build_pcssii_lng_a300_600f.vspscript` and `models/build_pcssii_lng_md11f.vspscript` via `make sync-scripts`.

### Expansion Round — 12 High-Value Additions (Completed)
1. **Global SI ↔ Imperial Unit Toggle (`src/utils/units.ts`, `src/context/UnitContext.tsx`, `HeaderBar.tsx`, `src/router.tsx`)**: Header `SI | IMP` toggle persisted in `localStorage` (`openvsp_studio_unit_system_v1`) and wired into Explorer KPIs, 3D Viewer bbox readout, Stability, Waterfall, CG Envelope, V-n Diagram, and Cryo panels.
2. **Built-in `.vsp3` Geometry Health Linter (`src/utils/vsp3Linter.ts`, `AeroExplorerPage.tsx`)**: Flags non-monotonic stations, zero-span wings, duplicate names, orphan parent refs, and overly thin airfoils inside `Geometry → Lint`.
3. **Batch Multi-`.vsp3` Upload UX (`src/components/GlobalUploadModal.tsx`)**: Keeps upload modal open for multi-file batches and provides a direct `Open Explorer` action when 2+ models are queued.
4. **A vs. B Drag & Wetted-Area Waterfall Chart (`src/utils/dragWaterfall.ts`, `src/components/DragWaterfallChart.tsx`)**: Component-level A-to-B delta waterfall with duplicate symmetric name aggregation inside `Drag → Waterfall`.
5. **Control Surface & Horizontal-Tail Trim Drag Estimator (`src/utils/trimDrag.ts`, `src/components/StabilityPanel.tsx`)**: Computes tail downforce and induced trim drag from CG offset and editable `Cm₀` (labeled as a screening estimate).
6. **CG Travel Envelope / "Potato Chart" (`src/utils/cgEnvelope.ts`, `src/components/CgEnvelopeChart.tsx`, `StabilityPanel.tsx`)**: 8-point loading loop across mission phases showing forward/aft CG excursion relative to limits.
7. **FAR Part 25 V-n Flight Envelope & Climb/Ceiling (`src/utils/flightEnvelope.ts`, `src/components/VnDiagramChart.tsx`, `AeroExplorerPage.tsx`)**: Maneuver/gust V-n envelope (`VS1`, `VA`, `VC`, `VD`) inside `Envelope → V-n`.
8. **Cryogenic Tank Boil-Off, Pressure & MLI Thermal Budget (`src/utils/cryoThermal.ts`, `src/components/CryoThermalPanel.tsx`, `AeroExplorerPage.tsx`)**: LNG / LH₂ boil-off rate, tank pressure trend, and MLI thickness mass trade inside `Drag → Cryo`.
9. **3D Surface Coloring by Physics Metric (`src/three/vsp3Scene.ts`, `Vsp3ViewerCanvas.tsx`, `Vsp3ViewerPage.tsx`)**: Switches between `Material`, `Drag Share %`, `Form Factor`, and wing `Cl(y)` vertex-color heatmap with live gradient legend.
10. **What-If Undo/Redo Stack & Pinned Checkpoints (`src/components/WhatIfDrawer.tsx`)**: Full `past`/`future` undo/redo history and named `Pin` checkpoints with `Δf` badges and one-click restore.
11. **One-Click `Attach Results` & `OpenVSP-Verified` Badge (`AeroExplorerPage.tsx`)**: Surfaces verification provenance directly alongside headline KPIs with quick sidecar attachment.
12. **CAD-to-Solver Component-Name Drift Indicator (`src/utils/repoIntegrity.ts`, `AeroExplorerPage.tsx`)**: Audits `.vsp3` component names against solver CSV rows inside `Geometry → Lint`.
- **Advanced TypeScript Unit Tests (`tests/ts/advanced.test.ts`)**: 8 new `node:test` assertions covering `units`, `vsp3Linter`, `dragWaterfall`, `trimDrag`, `cgEnvelope`, `flightEnvelope`, `cryoThermal`, and `repoIntegrity` (18/18 total TS tests passing).

---

## Verification Log

| Date | Check | Result | Notes |
|---|---|---|---|
| 2027-01-02 | Baseline (`compile_applet`, `lint_applet`, `make test`) | Passed | 0 TS/build errors; 17/17 Python unit tests OK |
| 2027-01-02 | Sprint 1 (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors |
| 2027-01-02 | Sprint 2 (`compile_applet`, `lint_applet`) | Passed | Fixed `computeSolverResiduals(activeVariant, pureEst.variant)` in `AeroExplorerPage.tsx` |
| 2027-01-02 | Sprint 3 (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors |
| 2027-01-02 | Sprint 4 (`compile_applet`, `lint_applet`, `restart_dev_server`) | Passed | 0 TS/build errors; dev server restarted |
| 2027-01-02 | Final Round (`npx tsx --test tests/ts/physics.test.ts`, `make test`) | Passed | 10/10 TS physics tests OK; 17/17 Python tests OK |
| 2027-01-02 | Final Round (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors after adding `howCalculated` on 8 glossary entries & typing `ExplorerSearch` in `src/router.tsx` |
| 2027-01-02 | Repo Sync Audit (`make validate`, `make check-sync`, `make test`) | Passed | 0 warnings; 3 `_APEX_LNG` geom names synced with `dream-with-us` (`515b086`); 17/17 Python tests OK |
| 2027-01-02 | Expansion Round (`npx tsx --test tests/ts/physics.test.ts tests/ts/advanced.test.ts`, `make test`) | Passed | 18/18 TS tests OK; 17/17 Python tests OK |
| 2027-01-02 | Expansion Round (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors (`tsc --noEmit` clean) |
