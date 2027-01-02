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

---

## Verification Log

| Date | Check | Result | Notes |
|---|---|---|---|
| 2027-01-02 | Baseline (`compile_applet`, `lint_applet`, `make test`) | Passed | 0 TS/build errors; 17/17 Python unit tests OK |
| 2027-01-02 | Sprint 1 (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors |
| 2027-01-02 | Sprint 2 (`compile_applet`, `lint_applet`) | Passed | Fixed `computeSolverResiduals(activeVariant, pureEst.variant)` in `AeroExplorerPage.tsx` |
| 2027-01-02 | Sprint 3 (`compile_applet`, `lint_applet`) | Passed | 0 TS/build errors |
| 2027-01-02 | Sprint 4 (`compile_applet`, `lint_applet`, `restart_dev_server`) | Passed | 0 TS/build errors; dev server restarted |
