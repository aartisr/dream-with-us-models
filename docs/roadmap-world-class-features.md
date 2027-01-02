# OpenVSP Studio — World-Class Feature & Engineering Roadmap

> **Document Purpose:** Complete, implementation-ready technical blueprint for evolving **OpenVSP Studio** from a generic `.vsp3` analyzer and 3D viewer into a flagship aerospace design workbench—while strictly preserving **10/10 usability, zero cognitive overload, scientific honesty, and deterministic client-side execution**.

---

## 1. Guiding Principles & Non-Negotiable Constraints

1. **Zero Cognitive Overload (Progressive Disclosure):**
   - Preserve the strict 3-zone header (`OpenVSP Studio` | `Explorer · 3D Viewer · Guide` | `Upload .vsp3`).
   - Never add extra top-level navigation tabs for every feature. Fold new capabilities cleanly into existing routes, collapsible side/bottom drawers, and calm segmented views.
   - Show **4 headline KPIs max** in any summary strip. Put deeper charts (spanwise distributions, sensitivity tornadoes, stability envelopes) inside dedicated analytical tabs or on-demand panels.
2. **Strict Scientific Honesty & Provenance:**
   - Every displayed value must explicitly declare its origin:
     - **OpenVSP Archive** (`openvsp_archive`) — committed solver CSV/polar artifacts from OpenVSP 3.57.1.
     - **Solver Overlay** (`imported_csv`) — user-attached `_CompGeom.csv`, `_ParasiteBuildUp.csv`, or `.polar` files.
     - **Physics Estimate** (`estimated`) — deterministic client-side calculation directly from `.vsp3` XML geometry.
   - Never fabricate solver outputs when a geometry lacks the required component (e.g., show an honest empty state for wing-dependent metrics on wingless bodies).
3. **100% Client-Side, Privacy-First, Zero Backend Dependency:**
   - All parsing, physics solvers, SVG blueprint projection, `.vsp3` XML mutation/export, and PDF/print report generation run in pure TypeScript inside the browser.
   - Zero API keys, zero telemetry, zero external uploads of proprietary `.vsp3` aircraft models.
4. **WebGL Performance & Visual Craft:**
   - Never place CSS `backdrop-filter` / `backdrop-blur` over active WebGL canvases.
   - Maintain coalesced rendering (`requestRender()`), clean GPU geometry/material disposal on model swap, and smooth camera damping.
   - Preserve existing Python/OpenVSP repo pipeline (`make test`, `scripts/validate_configs.py --strict`, `make check-sync`).
5. **Typography & Aesthetic Restraint:**
   - `Plus Jakarta Sans` UI + `IBM Plex Mono` (`tabular-nums`) data/metrics.
   - Alabaster canvas (`#f8fafc`), hairline borders (`#e2e8f0`), deep slate ink (`#0f172a`), calibrated cobalt accent (`#2563eb`), emerald (`#059669`) for verified favorable deltas/passes, amber (`#d97706`) for cautions/estimates.

---

## 2. Master Feature Inventory & Phasing Matrix

| Phase | Feature | Primary Route / Location | New / Extended Modules | Priority |
|---|---|---|---|---|
| **Phase 1** | **1A.** Live Spanwise Lift & Drag Distribution | Explorer → `Polar` sub-mode | `src/utils/spanwiseAero.ts`, `src/components/SpanwiseChart.tsx` | P0 |
| **Phase 1** | **1B.** Drag Polar Decomposition & Breguet Range | Explorer → `Drag Buildup` & `Mission` sub-panel | `src/utils/missionPerf.ts`, `src/components/DragBucketChart.tsx`, `src/components/MissionRangePanel.tsx` | P0 |
| **Phase 1** | **1C.** Solver Verification & Residual Audit | Explorer → KPI / `Drag` / `Geometry` toggle | `src/utils/solverResiduals.ts`, `src/components/ResidualAuditTable.tsx` | P0 |
| **Phase 2** | **2A.** Airport Gate & Certification Rule Packs (3D Cage) | 3D Viewer dock + Explorer → `Envelope` | `src/utils/certificationRules.ts`, `src/three/gateCageOverlay.ts`, `src/components/RulePackSelector.tsx` | P0 |
| **Phase 2** | **2B.** 3D Side-by-Side Overlay (Ghost Diff) | 3D Viewer dock (`Compare` toggle) | `src/three/vsp3Scene.ts`, `src/routes/Vsp3ViewerPage.tsx` | P0 |
| **Phase 2** | **2C.** Dimensioned 3-View Engineering Blueprint (SVG) | Explorer → `Blueprint` view (inside `Envelope`) | `src/utils/blueprintProjector.ts`, `src/components/BlueprintView.tsx` | P0 |
| **Phase 3** | **3A.** Mass, CG, Tail Volume & Static Stability Estimator | Explorer → `Stability` sub-view | `src/utils/stabilityAnalyzer.ts`, `src/components/StabilityPanel.tsx` | P1 |
| **Phase 3** | **3B.** Geometry Fineness & Sweet-Spot Optimizer | Explorer → `Envelope` diagnostics | `src/utils/geometryOptimizer.ts`, `src/components/SweetSpotPanel.tsx` | P1 |
| **Phase 3** | **3C.** Multi-Model Trade-Study Matrix & Pareto Frontier | Explorer → `Compare` drawer/modal (multi-select) | `src/utils/paretoAnalyzer.ts`, `src/components/TradeStudyModal.tsx` | P1 |
| **Phase 4** | **4A.** Live "What-If" Geometry Studio + `.vsp3` Export | 3D Viewer side drawer + live Explorer sync | `src/utils/vsp3Mutator.ts`, `src/components/WhatIfDrawer.tsx` | P2 |
| **Phase 4** | **4B.** Automated ±5% Sensitivity Tornado Chart | Inside What-If / `Drag` sub-view | `src/utils/sensitivityAnalyzer.ts`, `src/components/SensitivityTornadoChart.tsx` | P2 |
| **Phase 5** | **5A.** One-Click Design Review Report (Print / PDF / PNG) | Global action inside Explorer model bar | `src/components/DesignReviewReport.tsx`, `src/utils/reportSnapshot.ts` | P1 |
| **Phase 5** | **5B.** Shareable URL State & Compressed Workspace Export | Explorer export menu | `src/utils/workspaceCodec.ts` | P2 |

---

## 3. Detailed Technical Specifications

---

### Phase 1 — Core Physics Depth & Scientific Credibility

#### 1A. Live Spanwise Lift & Induced-Drag Distribution (`src/utils/spanwiseAero.ts`)

**User Value:** Reviewers and aerodynamicists instantly see whether a wing's taper, twist, and winglets approximate an optimal elliptical lift loading or suffer root/tip overload and premature stall.

**Physics Method (Classical Prandtl Lifting-Line Theory — N-term Fourier Collocation):**
- Extract the primary wing's spanwise geometry `(y_i, c_i, α_twist(y_i), α_0(y_i), a_0)` from `WingSectionSpec[]` in `ParsedVsp3Model`, mirrored symmetrically across `y = 0` when `symPlanarXZ = true`.
- Discretize the half-span into `M = 20` cosine-clustered stations: `θ_m = m · π / (2M + 1)`, `y_m = (b/2) · cos(θ_m)`.
- Local 2D lift-curve slope (Prandtl-Glauert compressibility adjusted):
  `a_0(y) = (2π / sqrt(1 - M_inf²)) · cos(Λ_c/4)` (optional viscous factor `η = 0.95`).
- Solve the linear system for odd Fourier coefficients `A_1, A_3, ..., A_{2M-1}` (symmetric flight):
  `Σ_{n odd} A_n · sin(nθ_m) · [ μ(θ_m) · n + sin(θ_m) ] = μ(θ_m) · sin(θ_m) · [ α - α_0(θ_m) + α_twist(θ_m) ]`
  where `μ(θ) = c(θ) · a_0(θ) / (4b)`.
- Output per span station:
  - Normalized span `2y / b ∈ [0, 1]`
  - Local circulation / dimensionless lift `c(y)·Cl(y) / (MAC·CL)`
  - Local section lift coefficient `Cl(y)` (highlights **earliest stall station** where `Cl / Cl_max` peaks)
  - Ideal elliptical reference curve `sqrt(1 - (2y/b)²)`
  - Induced downwash angle `α_i(y)` and local induced drag contribution `cdi(y)`
  - Span efficiency factor `e = 1 / (1 + δ)` where `δ = Σ_{n>1} n · (A_n / A_1)²`
- **Winglet Correction:** When outer wing panel dihedral exceeds `45°`, apply an effective aspect ratio / tip-vortex attenuation factor `AR_eff ≈ AR · (1 + 1.9 · h_w / b)` (Raymer/Whitcomb rule of thumb) and clearly tag it as a heuristic adjustment.

**Component (`src/components/SpanwiseChart.tsx`):**
- Clean SVG chart toggled inside the `Polar` tab via a calm segmented switch (`Polar Curve` | `Spanwise Load`).
- Interactive AoA slider (`-2°` to `+10°`) smoothly updates local `Cl(y)` and flags the predicted stall-onset location (`2y/b`).
- Optional overlay toggle: `Show ideal ellipse`.
- **Fallback:** For wingless models or pure imported `.polar` datasets without parsed wing sections, disable cleanly with a single-line hint.

**Acceptance Criteria:**
- Exact symmetric elliptic wing test (`c(y) = c0·sqrt(1-(2y/b)²)`, zero twist) produces `e ≥ 0.995` and `δ ≤ 0.005`.
- Computation completes in `< 5 ms` per AoA on the main thread (Gaussian elimination on a `20×20` matrix).

---

#### 1B. Drag Polar Decomposition & Breguet Range / Fuel-Burn Estimator

**User Value:** Translates abstract aerodynamic coefficients (`CD0`, `e`, `L/D`) into the real mission questions executives and judges ask: *How far does it fly? How much fuel does it burn? How much CO₂ does it emit?*

**Part 1 — Drag Decomposition (`src/components/DragBucketChart.tsx`):**
- Stacked area / multi-line SVG chart across AoA or `CL` showing:
  - **Skin friction drag** (`Cf · Swet / Sref`)
  - **Form & pressure drag** (`(FF - 1) · Cf · Swet / Sref`)
  - **Interference / excrescence allowance** (`(Q - 1) · Cf · Swet / Sref` + optional configurable excrescence %)
  - **Lift-induced drag** (`CL² / (π · e · AR)`)
- Shows the **minimum-drag `CL`**, **max-range `CL` (`√(CD0 / 3k)`)**, and **max-endurance `CL` (`√(3·CD0 / k)`)** reference ticks.

**Part 2 — Breguet Range & Fuel-Burn Calculator (`src/utils/missionPerf.ts`, `src/components/MissionRangePanel.tsx`):**
- Fuel presets (customizable):
  - **Jet-A1:** `LHV = 43.1 MJ/kg`, density `804 kg/m³`, `CO₂ = 3.16 kg/kg`
  - **LNG (Cryogenic Methane):** `LHV = 50.0 MJ/kg`, density `422 kg/m³`, `CO₂ = 2.75 kg/kg`
  - **LH₂ (Liquid Hydrogen):** `LHV = 120.0 MJ/kg`, density `70.8 kg/m³`, `CO₂ = 0.00 kg/kg` (tank-to-wake)
  - **SAF Blend (50/50):** `LHV = 43.6 MJ/kg`, density `790 kg/m³`, lifecycle delta configurable
- Auto-populates available **fuel volume** from parsed `cryo_tank` components (if present) or wing fuel volume proxy (`~0.55 · wing_vol_m3` for Jet-A), while remaining user-editable.
- Computes classic jet **Breguet Range Equation**:
  `R = (V / (g · TSFC)) · (L / D) · ln(W_initial / W_final)`
  and **Endurance**:
  `E = (1 / (g · TSFC)) · (L / D) · ln(W_initial / W_final)`
- Reports: Estimated cruise range (`nm` & `km`), endurance (`hr`), fuel mass (`t`), payload-range sensitivity indicator, and direct `CO₂` emissions (`t` per trip & `g / tonne-km`).
- For **paired Clean vs. LNG models** (built-in 767-300F, A300-600F, MD-11F), automatically displays the **side-by-side range & CO₂ delta**.

**UI Placement:** Compact sub-mode inside the `Drag Buildup` tab (`Breakdown` | `Polar Decomposition` | `Mission & Range`) so the main Explorer keeps its calm 4-tab layout.

**Acceptance Criteria:**
- Unit tests verify Breguet range matches hand calculation within `0.1%`.
- Explicit disclaimer label: `Preliminary mission estimate — assumes constant L/D, TSFC, and cruise altitude.`

---

#### 1C. Solver Verification & Residual Audit (`src/utils/solverResiduals.ts`)

**User Value:** Whenever a user attaches real OpenVSP `_CompGeom.csv`, `_ParasiteBuildUp.csv`, or `.polar` files—or views the 3 built-in reference models—they can inspect **exactly how closely the browser physics estimator matches OpenVSP 3.57.1** (building extraordinary scientific trust).

**Functionality:**
- Always computes the client-side `analyzeVsp3Model()` baseline for both uploaded models (when sidecars are attached) and built-in models (once `.vsp3` is fetched).
- Matches rows by component name (aggregating duplicate symmetric entries like `Nacelles_CF6_80C2_Twin`).
- Computes per-component and total residuals:
  - `Swet`: estimate vs. solver (`Δ m²`, `Δ %`)
  - `Volume`: estimate vs. solver (`Δ m³`, `Δ %`)
  - `FF`: estimate vs. solver (`Δ %`)
  - `Cf`: estimate vs. solver (`Δ %`)
  - `f` & `CD0`: estimate vs. solver (`Δ counts`, where `1 count = 0.0001`)
  - `L/D @ 2°` (when `.polar` present)
- Displays a quiet verification summary line (e.g., `Estimator agreement: Swet ±2.4% · f ±1.8% vs OpenVSP 3.57.1`).
- Highlights any component exceeding a configurable threshold (`> 10%` delta) in amber with a plain-English reason (e.g., *boolean intersection overlap*, *missing interference factor*, *non-NACA airfoil*).

**Acceptance Criteria:**
- Duplicate symmetric names in CSVs never produce React duplicate-key warnings or mismatched diffs.
- Built-in `767-300F` Clean `FF` agreement validates within `< 0.5%` on fuselage and main wing.

---

### Phase 2 — Unforgettable Visual & Spatial Tools

#### 2A. Airport Gate & Certification Rule Packs + 3D Cage Overlay

**User Value:** Turns dry compliance tables into an instant visual gut check—reviewers immediately see a winglet kissing or clearing the FAA ADG IV taxiway box inside the 3D viewport.

**Supported Rule Packs (`src/utils/certificationRules.ts`):**
| Rule Pack | Wingspan Limit | Tail Height Limit | Optional Length Ref | Use Case |
|---|---|---|---|---|
| **FAA ADG III** | `36.0 m` (118 ft) | `13.7 m` | `45.0 m` | Regional / narrowbody |
| **FAA ADG IV** | `52.12 m` (171 ft) | `18.29 m` (60 ft) | `65.0 m` | 767-300F / A300-600F / MD-11F |
| **FAA ADG V** | `65.0 m` (214 ft) | `20.0 m` | `76.0 m` | Large widebody |
| **FAA ADG VI** | `80.0 m` (262 ft) | `24.4 m` | `80.0 m` | Super-heavy |
| **ICAO Code C** | `36.0 m` | — | — | International regional |
| **ICAO Code D** | `52.0 m` | — | — | International widebody |
| **ICAO Code E** | `65.0 m` | — | — | Long-haul widebody |
| **Custom Box** | User inputs (`m`) | User inputs (`m`) | User inputs (`m`) | UAV launch rail / hangar / trailer |

**3D Cage Overlay (`src/three/gateCageOverlay.ts`):**
- Crisp wireframe bounding box seated cleanly at the aircraft ground plane (`minZ` of model bbox or landing-gear datum), rendered with subtle dashed `LineSegments` in Three.js.
- Color-coded edges:
  - Calm slate-emerald (`#10b981`) when the active model fits inside the rule envelope.
  - Amber-red (`#dc2626`) on the **specific breached axis** (span wall vs. height ceiling vs. length wall) so the user instantly sees *which* dimension fails.
- Compact floating dimension labels projected cleanly onto the viewport corners (or minimal CAD callout lines without backdrop blur).
- **UI Placement:** One clean `Gate` toggle in the 3D Viewer dock (opens a small dropdown for rule pack selection) + matching rule pack selector in Explorer's `Envelope` tab.

**Acceptance Criteria:**
- Correctly flags `767-300F` LNG (`52.1 m`) as passing ADG IV (`≤ 52.12 m`) and failing ADG III (`> 36.0 m`).
- Disposes Three.js geometries and materials cleanly when toggled off or switching rule packs.

---

#### 2B. 3D Side-by-Side Overlay (Ghost Diff)

**User Value:** The single most persuasive visual for reviewing aircraft modifications (dorsal fairings, winglet retrofits, fuselage stretches, or comparing two completely different uploaded `.vsp3` concepts).

**Modes:**
1. **Ghost Overlay (default):** Active model renders normally (`Shaded` or `Hardware`); reference model renders aligned on the same nose or CG datum as a translucent wireframe/ghost mesh (distinct subtle cobalt or charcoal tint, `depthWrite: false`).
2. **Split Plane Wipe:** Interactive horizontal/longitudinal clipping slider (`THREE.Plane` on renderer local clipping) wipes smoothly between Model A and Model B along the fuselage axis.
3. **Datum Alignment Options:** `Nose (X = 0)` · `Wing Root LE` · `Bounding Center` (critical when comparing models with different XML coordinate origins).

**Integration:**
- Extend `src/three/vsp3Scene.ts` with an optional `compareModel: ParsedVsp3Model | null`, `compareMode: 'ghost' | 'clip'`, `compareAlign: 'nose' | 'center'`, and `clipFraction: number`.
- Built-in models default to comparing `LNG` vs. `Clean` in one click (`Compare Clean`).
- Uploaded models let the user pick any other uploaded or built-in model from a compact dropdown inside the viewer dock.
- Add a clean `Volume / Span / Length` delta badge right next to the viewer top-left readout when Ghost Diff is active.

**Acceptance Criteria:**
- Enabling/disabling Ghost Diff does not reset the user's current camera angle.
- No z-fighting flicker between overlapping identical fuselage surfaces (use `polygonOffset` / subtle scale bias `1.001` on ghost wireframe).
- Smooth performance on software WebGL (disable double-pass clipping unless `clip` mode is active).

---

#### 2C. Dimensioned 3-View Engineering Blueprint (SVG)

**User Value:** Instant publication-grade orthographic **Top, Side, and Front** engineering line drawings generated directly from *any* `.vsp3` model—ideal for papers, competition slide decks, patents, and engineering reviews.

**Projection Engine (`src/utils/blueprintProjector.ts`):**
- Projects every parsed `Fuselage`, `Stack`, `Wing` (mirrored if `symPlanarXZ`), `Pod`, `Ellipsoid`, and `Prop` into 2D orthographic silhouettes in exact meters:
  - **Top Planform (X–Y plane):** Fuselage outline, wing root/kink/tip chords, sweep line, horizontal tail, nacelles/pods.
  - **Side Elevation (X–Z plane):** Nose-to-tail fuselage profile, dorsal fairing/cryo tanks, vertical tail fin, wing dihedral/chord profile, nacelle clearance.
  - **Front View (Y–Z plane):** Cabin cross-section super-ellipse, wingspan + dihedral + winglets, vertical fin height, engine spacing.
- Automatic CAD dimension lines (non-overlapping outer offsets):
  - Overall Length `L` (X)
  - Overall Wingspan `b` (Y)
  - Overall Height `H` (Z)
  - Optional ADG IV / active rule-pack dashed envelope overlay
  - Wing quarter-chord sweep angle arc (`Λ_c/4`)
  - Optional X-station ruler ticks (meters from nose)
- **Exports:**
  - `Download SVG` (infinite-resolution vector graphic for Illustrator, LaTeX, Figma, PowerPoint)
  - `Download PNG` (`2×` crisp raster export via offscreen `<canvas>`)
- **UI Placement:** Inside Explorer → `Envelope` tab as a calm toggle (`Summary` | `3-View Blueprint`) with a subtle paper-white drafting frame and monochrome/cobalt ink toggle (`Blueprint Classic` vs. `Engineering Monochrome`).

**Acceptance Criteria:**
- Generates clean, non-overlapping SVG drawings for single-fuselage jets, BWB/flying wings, twin-boom UAVs, and wingless rockets.
- SVG includes proper `viewBox`, `<title>`, and clean title block (`Model Name`, `Scale`, `Units: m`, `Date`).

---

### Phase 3 — Systems Engineering, Optimization & Trade Studies

#### 3A. Mass, CG, Tail Volume & Static Stability Estimator (`src/utils/stabilityAnalyzer.ts`)

**User Value:** Shifts the app from *geometry & drag* to *complete aircraft conceptual design*—checking whether the plane actually balances and flies stably without needing an external spreadsheet.

**Physics Model:**
1. **Component Centroids `(x_cg, y_cg, z_cg)`:**
   - Integrate directly from the same parsed cross-sections/panels already built in `vsp3Analyzer.ts` (`x_c = ∫ x·dV / V` for bodies, panel-area-weighted quarter-chord / `0.4·MAC` centroids for wings/tails).
2. **Conceptual Mass Buildup (Parametric Fractions — fully user-editable):**
   - Optional quick-pick aircraft class presets: `Widebody Freighter`, `Narrowbody Airliner`, `Regional Turboprop`, `UAV / Glider`, `Custom`.
   - Applies editable surface-density / volumetric-density proxies (e.g., fuselage shell `kg/m²`, wing box `kg/m²`, propulsion pod mass, fuel tank + cryogenic insulation mass from `cryo_tank` volume, payload mass & longitudinal station).
   - Computes **OEW**, **Fuel Mass**, **Payload**, **MTOW**, and **CG Envelope** (`Empty CG`, `Loaded CG`, `MTOW CG`).
3. **Aerodynamic Center & Static Margin:**
   - Wing aerodynamic center `x_ac,w` at `0.25·MAC` (with slight fuselage destabilizing shift estimate).
   - Horizontal & Vertical **Tail Volume Coefficients** (Raymer standard):
     - `V_h = (S_h · L_h) / (S_w · MAC)` (benchmark band: `0.50 – 1.00`)
     - `V_v = (S_v · L_v) / (S_w · b)` (benchmark band: `0.04 – 0.09`)
   - Neutral point estimate:
     `x_NP ≈ x_ac,w + η_h · V_h · (a_h / a_w) · (1 - dε/dα)`
   - **Static Margin:**
     `SM = (x_NP - x_CG) / MAC`
     - `5% – 15%`: Healthy positive longitudinal stability (emerald)
     - `0% – 5%`: Relaxed / fly-by-wire margin (amber)
     - `< 0%`: Statically unstable — flags warning clearly (red)
     - `> 20%`: Over-stable / high trim drag caution (amber)
4. **Visual Output (`src/components/StabilityPanel.tsx`):**
   - Clean horizontal **fuselage balance bar** showing `MAC` span, `x_CG` (empty/fuel/payload markers), and `x_NP` marker with instant drag/adjust sliders for payload & fuel load.
   - Compact `V_h`, `V_v`, and `SM` readouts with benchmark bars.

**Acceptance Criteria:**
- Clearly tagged as `Conceptual Class-I mass & balance estimate — replace with OEM weights for certification.`
- Gracefully skips longitudinal stability calculations when no horizontal tail or wing is present (still computes volume-weighted geometric centroid).

---

#### 3B. Geometry Fineness & Sweet-Spot Optimizer (`src/utils/geometryOptimizer.ts`)

**User Value:** Instead of just displaying numbers, acts like a senior NASA aerodynamicist giving 3–5 concrete, ranked, actionable engineering observations.

**Evaluated Heuristic Benchmarks:**
| Metric | Typical Subsonic Transport Band | Check Logic |
|---|---|---|
| Fuselage Fineness Ratio (`L / D_eq`) | `7.5 – 12.0` | Flags blunt pressure drag (`< 6`) or excessive wetted area (`> 14`) |
| Main Wing Aspect Ratio (`AR`) | `7.5 – 11.5` (gliders higher) | Context-aware by Flight Condition Mach preset |
| Wing Taper Ratio (`λ = c_t / c_r`) | `0.25 – 0.45` | Notes tip-stall risk (`< 0.22`) vs. induced drag penalty (`> 0.55`) |
| Wing Avg Thickness (`t/c`) | `0.09 – 0.14` (transonic) | Notes wave-drag risk at high Mach (`> 0.14` @ `M ≥ 0.75`) |
| Horizontal Tail Volume (`V_h`) | `0.50 – 1.00` | Suggests exact `±m` arm or `%` area delta to enter optimal band |
| Vertical Tail Volume (`V_v`) | `0.04 – 0.09` | Checks directional stability sizing |
| Fairing/Body Wetted Ratio (`Swet / Sref`) | `4.5 – 6.8` | Highlights parasitic bloat |

**Output (`src/components/SweetSpotPanel.tsx`):**
- Clean, calm range-track bars (marker dot on subtle shaded sweet-spot band) inside Explorer → `Envelope`.
- Up to 5 ranked, plain-English recommendations (e.g., *"Main wing t/c (15.2%) is thick for Mach 0.80 — reducing outer-panel thickness toward 11% cuts transonic wave drag risk."*).
- Zero hype language, zero vague AI fluff—100% deterministic aerodynamics rules.

---

#### 3C. Multi-Model Trade-Study Matrix & Pareto Frontier (`src/utils/paretoAnalyzer.ts`, `src/components/TradeStudyModal.tsx`)

**User Value:** Lets teams drop 3–10 `.vsp3` variants (plus any of the 3 built-in freighters) and immediately see **which airframes dominate the design space** and why.

**Functionality:**
- Triggered from a subtle `Compare All` button in Explorer's model library strip whenever `≥ 2` models exist (all 3 built-in models + any uploads qualify immediately!).
- **Axis Pickers (X vs. Y):**
  - Default X: `Parasite Drag Area f (m²)` (minimize) or `Wingspan (m)` (minimize)
  - Default Y: `Enclosed Fuel / Cryo Volume (m³)` (maximize) or `Cruise L/D` (maximize)
  - Supported metrics: `Swet`, `Wet Vol`, `Cryo Vol`, `f`, `CD0`, `L/D @ 2°`, `Peak L/D`, `Span`, `AR`, `Breguet Range`.
- **Exact Pareto Dominance Engine:**
  - Marks every point either **Pareto-Optimal (non-dominated)** or **Dominated** given each axis's minimize/maximize direction.
  - Draws a crisp step/polyline **Pareto Frontier** connecting optimal models in cobalt blue.
  - Hovering any dot displays model name, provenance (`archive` vs. `estimate`), and exact metric tuple; clicking switches straight to that model.
- **Sortable Trade Matrix Table:**
  - Side-by-side numeric comparison across all selected models with subtle winner highlights per column and one-click `Export CSV` for Excel/Google Sheets/LaTeX.

**Acceptance Criteria:**
- Correctly identifies non-dominated set for edge cases (ties, identical values, 2-model comparisons, wingless models gracefully excluded from `L/D` axes).

---

### Phase 4 — Interactive "What-If" Geometry Studio & Sensitivity Analysis

#### 4A. Live Parameter Lab + Modified `.vsp3` Download (`src/utils/vsp3Mutator.ts`, `src/components/WhatIfDrawer.tsx`)

**User Value:** Closes the loop from *read-only analysis* to *active design iteration*—tweak a wing or fairing in the browser, watch the 3D mesh and aerodynamics respond smoothly at 60 fps, and download a valid OpenVSP `.vsp3` file to open right back in OpenVSP!

**Safe XML Round-Trip Mutation (`vsp3Mutator.ts`):**
- Keeps the original raw XML string as the immutable source of truth (never loses custom OpenVSP tags, `User_Parms`, materials, or comments!).
- Uses `DOMParser` → surgical `setAttribute('Value', ...)` on exact `<Parm>` nodes → `XMLSerializer` so exported `.vsp3` files remain **100% OpenVSP 3.57+ compliant**.
- **Supported Live Parameters (scoped dynamically to components present in the loaded model):**
  - **Main Wing:** Span scale (`±20%`), Root/Tip sweep (`±15°`), Taper ratio / tip chord (`±25%`), Avg thickness `t/c` (`±30%`), Dihedral (`±5°`), Winglet tip dihedral/height (when outer panel exists).
  - **Fuselage / Fairing:** Length scale (`±15%`), Max width/height scale (`±15%`), Dorsal fairing height (when fairing exists).
  - **Cryo Tank / Pod:** Length (`±20%`), Fineness ratio (`±25%`).
- **Live Feedback Loop:**
  - Sliders update a transient `workingModel` (debounced only for heavy recomputations, direct smooth transform for 3D preview).
  - Top strip of the drawer shows live **Baseline → Modified** deltas (`L/D`, `f`, `Swet`, `Span`, `ADG IV pass/fail`).
  - Actions: `Reset to Original` · `Save as Variant` (adds directly to the global model library & Pareto frontier!) · `Download .vsp3` (saves clean modified XML).

**Acceptance Criteria:**
- Downloaded `.vsp3` re-parses cleanly through `parseVsp3Xml` with zero errors and preserves untouched nodes byte-for-node structurally.
- Built-in archive models can be forked into `What-If` variants without mutating `aero_bundle.json`.

---

#### 4B. Automated ±5% Sensitivity Tornado Chart (`src/utils/sensitivityAnalyzer.ts`, `src/components/SensitivityTornadoChart.tsx`)

**User Value:** Instantly answers the #1 judge/executive question: *"Which single design change gives us the biggest payoff?"*

**Method:**
- Runs a deterministic **one-at-a-time (OAT) central perturbation** (`±5%` or `±2°` for angles) on every available key geometric parameter:
  - Wing span, wing sweep, wing thickness `t/c`, wing taper ratio
  - Fuselage length, fuselage diameter/width
  - Fairing height/length (if present)
  - Nacelle size/fineness (if present)
- Target output selector: `Peak L/D` | `Parasite Drag f` | `CD0` | `Wetted Area Swet` | `Breguet Range`.
- Sorts drivers from largest swing to smallest and renders a crisp diverging horizontal **Tornado Bar Chart** centered on the baseline value (cobalt right = increase, slate left = decrease, exact `%` delta labels).
- Runs in `< 20 ms` purely in TypeScript using `analyzeVsp3Model`.

---

### Phase 5 — Publication Polish & Frictionless Sharing

#### 5A. One-Click Design Review Report (Print / PDF) (`src/components/DesignReviewReport.tsx`, `src/utils/reportSnapshot.ts`)

**User Value:** Generates a crisp, boardroom/AIAA-ready engineering summary packet in one click—no screenshots, no copy-pasting tables into Word or Slides.

**Contents (Clean 2-page A4 / Letter Print Layout via `@media print`):**
- **Page 1 — Executive Summary:**
  - Title block (Model name, `.vsp3` filename, provenance badge, active flight condition, date)
  - High-res isometric 3D WebGL snapshot (captured cleanly via `preserveDrawingBuffer` or on-demand synchronous `renderer.render()` + `toDataURL('image/png')`)
  - 4 Headline KPIs (`Swet`, `Volume`, `f`, `L/D`) + rule-pack pass/fail summary (e.g., ADG IV)
  - Key Sweet-Spot findings & Range/CO₂ summary (if configured)
- **Page 2 — Technical Appendix:**
  - Crisp vector 3-View Orthographic Blueprint (Top / Side / Front)
  - Polar chart + Parasite Drag buildup chart & top component table
  - Stability / CG summary bar + residual error summary (if solver CSVs attached)
  - Explicit methodology & disclaimer footer distinguishing solver data vs. physics estimates.

**Implementation:** Zero heavy PDF dependencies needed—render a dedicated print-styled view using `@media print` + `window.print()` (instant crisp vector text/SVG + native browser "Save as PDF"), plus a quick `Download 3D PNG` button inside the viewer.

---

#### 5B. Shareable Workspace State & Export Bundle (`src/utils/workspaceCodec.ts`)

**User Value:** Engineers can share exact trade studies, custom flight conditions, comparison pairs, and What-If deltas without emailing bulky screenshots.

**Capabilities:**
- **URL Search Param Sync:** Persists `model`, `compare`, `condition`, `rulePack`, `tab`, and `variant` cleanly in URL params so copying the browser link reopens the exact view.
- **Compressed Workspace JSON Export/Import:** One-click `Export Workspace (.json)` bundling all uploaded `.vsp3` records, attached sidecars, active flight condition, rule pack, and saved What-If variants so colleagues can import the full study in one drag-and-drop.
- **Structured CSV Exports:** Clean CSV downloads for `CompGeom`, `ParasiteBuildUp`, `Polar`, `Spanwise Load`, and `Trade-Study Matrix`.

---

## 4. UI / UX Architecture (Zero Cognitive Overload Guarantee)

To keep the interface calm even with all 13 capabilities active:

```
Header (3 zones, unchanged height h-14)
├── Zone 1: OpenVSP Studio
├── Zone 2: Explorer | 3D Viewer | Guide
└── Zone 3: Upload .vsp3

Explorer Route (/)
├── Model Library Strip (+ Upload · Compare All [opens TradeStudyModal])
├── Focused Hero Row (Model Name · Provenance · Inspect 3D · Export Menu [JSON/CSV/Report])
├── Contextual Strip (only for uploaded models: Flight Condition · Compare · Attach CSV)
├── 4 Headline KPIs (Swet · Volume · Drag f · L/D)
└── 1 Primary Analytical Card (4 calm tabs, unchanged top-level count!)
    ├── Polar      → sub-switch: [Polar Curve | Spanwise Load]
    ├── Geometry   → [CompGeom Table | Solver Residuals (when available)]
    ├── Drag       → sub-switch: [Breakdown | Polar Decomposition | Mission & Range]
    └── Envelope   → sub-switch: [Summary & Checks | 3-View Blueprint | Stability | Sweet Spots]

3D Viewer Route (/viewer)
├── Unobstructed Full-Viewport WebGL Canvas (+ optional 3D Gate Cage & Ghost Diff)
├── Minimal Top-Left Readout (Model · Dimensions · Active Diff Deltas)
└── Collapsible Bottom Dock
    ├── Model Select · Variant (paired only) · Analyze · Upload · Controls Toggle
    └── Expanded Row: Views · Mode (Shaded/Cutaway/Wireframe) · Detail · Compare · Gate · What-If · Explode · Snapshot · Reset
```

Notice the magic of this layout: **zero extra top-level tabs, zero sidebar bloat, zero permanent modal clutter.** Every advanced capability appears exactly one intentional click away inside its natural home.

---

## 5. Planned File Architecture

### New Modules to Add
```text
src/utils/
├── spanwiseAero.ts          # Prandtl lifting-line solver (Fourier collocation)
├── missionPerf.ts           # Breguet range, endurance, fuel/CO2 calculators
├── solverResiduals.ts       # Estimate vs. OpenVSP CSV/polar residual audit
├── certificationRules.ts    # FAA ADG III–VI, ICAO C–E, Custom box rule packs
├── blueprintProjector.ts    # Orthographic Top/Side/Front SVG projection + dimensioning
├── stabilityAnalyzer.ts     # Component CG, mass fractions, Vh/Vv, neutral point, SM
├── geometryOptimizer.ts     # Fineness/AR/taper/tc/tail sweet-spot heuristics
├── paretoAnalyzer.ts        # Multi-model dominance & Pareto frontier computation
├── vsp3Mutator.ts           # Safe DOM XML parameter mutator & .vsp3 exporter
├── sensitivityAnalyzer.ts   # ±5% OAT central perturbation tornado engine
├── reportSnapshot.ts        # WebGL snapshot & SVG/PNG export helpers
└── workspaceCodec.ts        # Full workspace JSON & CSV table exporters

src/three/
└── gateCageOverlay.ts       # Dashed axis-colored airport gate / rule cage mesh

src/components/
├── SpanwiseChart.tsx
├── DragBucketChart.tsx
├── MissionRangePanel.tsx
├── ResidualAuditTable.tsx
├── RulePackSelector.tsx
├── BlueprintView.tsx
├── StabilityPanel.tsx
├── SweetSpotPanel.tsx
├── TradeStudyModal.tsx
├── WhatIfDrawer.tsx
├── SensitivityTornadoChart.tsx
└── DesignReviewReport.tsx
```

### Existing Modules Extended (Surgical Edits Only)
- `src/types/vsp3.ts` — optional `sourceVariantOf` metadata for forked What-If models.
- `src/three/vsp3Scene.ts` — optional `compareModel`, `compareMode` (`ghost`/`clip`), `compareAlign`, `clipFraction`, `gateRulePack`, `capturePng()`.
- `src/context/ModelLibraryContext.tsx` — active `rulePack`, `saveVariant()` for What-If forks, workspace import/export, CSV export helpers.
- `src/routes/AeroExplorerPage.tsx` — sub-switches inside existing 4 tabs + `Compare All` modal trigger + Report/CSV export menu.
- `src/routes/Vsp3ViewerPage.tsx` — dock toggles for `Compare`, `Gate`, `What-If`, and `PNG Snapshot`.
- `src/routes/EngineeringGuidePage.tsx` — add glossary entries explaining Spanwise Load, Oswald `e`, Breguet Range, Static Margin, `Vh`/`Vv`, Pareto Frontier, and Residual Verification.

---

## 6. Verification, Testing & Performance Budgets

### Automated Test Plan
Add unit tests (pure TypeScript / Vitest or Node test runner compatible with existing `package.json`) covering:
1. **`spanwiseAero`:** Analytical elliptic wing check (`e ≥ 0.995`), symmetric load invariance, twist washout shifting peak `Cl` inboard.
2. **`missionPerf`:** Hand-verified Breguet range & CO₂ values across Jet-A, LNG, and LH₂ presets; zero-division safety.
3. **`solverResiduals`:** Duplicate symmetric component aggregation (`Nacelles_CF6_80C2_Twin`), residual count precision against real `models/Boeing_767-300_Baseline_*.csv`.
4. **`certificationRules`:** Boundary checks at exact `52.12 m` / `18.29 m` ADG IV limits (pass at `52.12`, fail at `52.13`).
5. **`blueprintProjector`:** Valid finite SVG coordinates for widebody, wingless pod, and empty model edge cases.
6. **`stabilityAnalyzer`:** Correct centroid integration on uniform cylinder (`L/2`) and static margin sign inversion when moving CG aft of NP.
7. **`paretoAnalyzer`:** Multi-objective dominance correctness with ties and mixed min/max axes.
8. **`vsp3Mutator`:** Round-trip XML mutation test ensuring modified `.vsp3` re-parses cleanly through `parseVsp3Xml` with exact updated dimensions and untouched sibling tags.

### Performance & Quality Budgets
- Initial Explorer bundle & paint: keep heavy 3D/report/blueprint panels lazy-loaded (`React.lazy`) so initial load stays instant.
- Lifting-line + stability + sensitivity recomputation: `< 25 ms` total per model update on main thread.
- `compile_applet` + `lint_applet` must pass with **0 errors**.
- Existing Python/OpenVSP pipeline (`make test`, `scripts/validate_configs.py --strict`, `make check-sync`) remains **100% passing and untouched**.
- Check every list/table render for unique React keys (always `${id_or_name}-${idx}` when OpenVSP outputs can duplicate names).

---

## 7. Recommended Execution Order

1. **Sprint 1 (Highest Immediate "Wow" + Zero Risk):**
   - `2A` Airport Gate Cage Overlay & Rule Packs
   - `2B` 3D Ghost Diff Overlay
   - `2C` Dimensioned 3-View Orthographic SVG Blueprint
2. **Sprint 2 (Nobel-Grade Engineering Credibility):**
   - `1A` Spanwise Lift & Drag Distribution (Prandtl Lifting-Line)
   - `1B` Drag Polar Decomposition + Breguet Range / CO₂ Estimator
   - `1C` Solver Verification & Residual Audit
3. **Sprint 3 (Executive Decision Engine):**
   - `3A` Mass, CG, Tail Volume & Static Stability Estimator
   - `3B` Geometry Fineness & Sweet-Spot Optimizer
   - `3C` Multi-Model Trade-Study Matrix & Pareto Frontier
4. **Sprint 4 (Interactive Design Loop & Polish):**
   - `4A` Live "What-If" Geometry Studio + `.vsp3` Round-Trip Export
   - `4B` ±5% Sensitivity Tornado Chart
   - `5A` One-Click Design Review Report (Print / PDF / PNG)
   - `5B` Shareable URL State & Compressed Workspace Bundle

---

## 8. Out-of-Scope / Explicit Guardrails

- No server-side execution of OpenVSP C++ binaries inside the browser SPA (users can still run OpenVSP locally via the repo `Makefile` and drop exact CSV/polar outputs into the app).
- No LLM/chatbot UI unless explicitly requested later.
- No fake CFD streamlines, fabricated shock contours, or unverified structural FEA stress numbers—every visual must reflect real equations computed directly from the geometry.
