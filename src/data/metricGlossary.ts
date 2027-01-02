/**
 * Single source of truth for plain-English explanations, formulas, analogies,
 * and Dream With Us (PCSSII-LNG) engineering relevance across every metric in the app.
 */

import type { AirframeRecord } from '../types/aero';
import { formatDeltaPct, formatMetric } from '../utils/aeroMath';

export type MetricCategory = 'geometry' | 'drag' | 'aerodynamics' | 'design';

export type MetricId =
  | 'compgeom_wet_area'
  | 'compgeom_wet_vol'
  | 'compgeom_theo_area'
  | 'compgeom_theo_vol'
  | 'parasite_drag_area'
  | 'cd0_form'
  | 'form_factor_ff'
  | 'skin_friction_cf'
  | 'reynolds_number'
  | 'interference_q'
  | 'parasite_share'
  | 'vspaero_lod'
  | 'vspaero_clw'
  | 'vspaero_cdw'
  | 'aoa_deg'
  | 'flight_conditions'
  | 'adg_iv_bounds'
  | 'tank_architecture'
  | 'vsp3_cad'
  | 'spanwise_load'
  | 'oswald_e'
  | 'breguet_range'
  | 'payload_range'
  | 'drag_divergence_mdd'
  | 'static_margin'
  | 'tail_volume'
  | 'pareto_frontier'
  | 'residual_audit';

export interface MetricGuideEntry {
  id: MetricId;
  term: string;
  shortLabel: string;
  plainTitle: string;
  category: MetricCategory;
  unit: string;
  shortHover: string;
  dreamWithUsQuick: string;
  analogy: string;
  explanation: string;
  howCalculated: string;
  formula?: string;
  howToRead: string;
  dreamWithUsRelevance: string;
  liveSummary?: (airframe: AirframeRecord) => string;
}

export const METRIC_CATEGORY_LABELS: Record<MetricCategory, string> = {
  geometry: '3D Geometry (CompGeom)',
  drag: 'Friction & Shape Drag (ParasiteBuildUp)',
  aerodynamics: 'Lift & Cruise Efficiency (VSPAERO)',
  design: 'Dream With Us (PCSSII-LNG) Design Rules',
};

export const METRIC_GLOSSARY: Record<MetricId, MetricGuideEntry> = {
  compgeom_wet_area: {
    id: 'compgeom_wet_area',
    term: 'CompGeom Wetted Area (Swet)',
    shortLabel: 'Exterior Skin Touching Air',
    plainTitle: 'Total Outer Skin Surface Area Exposed to Airflow',
    category: 'geometry',
    unit: 'm²',
    shortHover:
      'Total exterior surface area of the airplane that actually touches rushing outside air — subtracting hidden seams where wings or fairings plug into the fuselage.',
    dreamWithUsQuick:
      'Every square meter of added dorsal fairing skin creates friction drag in cruise, directly increasing fuel burn.',
    analogy:
      'Imagine dunking the finished toy airplane into a bucket of paint (or shrink-wrapping it tightly). Only the painted outer shell counts — the hidden roots where the wing slides inside the body stay dry.',
    explanation:
      'In OpenVSP, Component Geometry (CompGeom) takes every 3D part (fuselage, wings, engines, dorsal fairing, stabilizers), merges them into a single watertight solid via boolean CSG intersection, and integrates the surface area of only the exterior triangles.',
    howCalculated:
      'OpenVSP tessellates each component into triangles, trims away interior faces buried inside another part (such as wing roots inside the fuselage or the bottom of the dorsal spine fairing), and sums the remaining outer triangle areas.',
    formula: 'S_wet = Sum of Exterior Triangle Areas (Union of all Geoms − Hidden Intersections)',
    howToRead:
      'Lower is better for fuel efficiency because air rubbing across skin creates friction drag. Adding external pods or dorsal tanks increases Swet.',
    dreamWithUsRelevance:
      'For Dream With Us, Swet quantifies the exact aerodynamic cost of carrying bulky cryogenic LNG externally versus internally. Putting a 27.6 m conformal spine fairing atop the 767-300F adds +87.93 m² (+5.82%) of exterior skin, whereas the MD-11F hides twin cryogenic tanks inside its aft cabin and adds only +4.98 m² (+0.27%).',
    liveSummary: (a) =>
      `Clean ${formatMetric(a.clean.comp_geom.totals.wet_area_m2)} m² → LNG ${formatMetric(a.lng.comp_geom.totals.wet_area_m2)} m² (${formatDeltaPct(a.clean.comp_geom.totals.wet_area_m2, a.lng.comp_geom.totals.wet_area_m2)})`,
  },

  compgeom_wet_vol: {
    id: 'compgeom_wet_vol',
    term: 'CompGeom Wet Volume',
    shortLabel: 'True Net Aircraft Volume',
    plainTitle: 'Net Exterior Displacement Volume After Removing Overlaps',
    category: 'geometry',
    unit: 'm³',
    shortHover:
      'The true net 3D volume enclosed inside the merged outer skin of the aircraft, counting overlapping wing-fuselage intersections only once.',
    dreamWithUsQuick:
      'Measures how much physical volume the cryogenic fairing adds to the aircraft envelope for storing low-density LNG fuel.',
    analogy:
      'If you submerged the sealed model airplane in water, the exact amount of water it displaces is its Wet Volume — joining parts together does not double-count where they overlap.',
    explanation:
      'Liquid Natural Gas (LNG) takes roughly 4× as much tank volume per unit of energy as Jet-A kerosene (including thick MLI cryogenic insulation). Wet Volume confirms how much physical hull volume is gained when adding a conformal dorsal fairing or modified nose/wingtip.',
    howCalculated:
      'OpenVSP computes the signed divergence integral over the closed CSG-unioned outer mesh produced by CompGeom.',
    formula: 'V_wet = (1 / 6) × Sum over outer triangles of (v0 · (v1 × v2))',
    howToRead:
      'Shows true merged geometric volume. Comparing Clean vs. LNG Wet Volume reveals the exact exterior growth caused by the dorsal fairing and winglets.',
    dreamWithUsRelevance:
      'Dream With Us needs roughly 60–90 m³ of usable cryogenic tank and insulation envelope. On the 767-300F and A300F4-600R, Wet Volume rises ~14% exclusively because of the external dorsal conformal spine fairing that protects cargo deck space.',
    liveSummary: (a) =>
      `Clean ${formatMetric(a.clean.comp_geom.totals.wet_vol_m3)} m³ → LNG ${formatMetric(a.lng.comp_geom.totals.wet_vol_m3)} m³ (${formatDeltaPct(a.clean.comp_geom.totals.wet_vol_m3, a.lng.comp_geom.totals.wet_vol_m3)})`,
  },

  compgeom_theo_area: {
    id: 'compgeom_theo_area',
    term: 'Theo Area (Theoretical Area)',
    shortLabel: 'Raw Part Area Before Joining',
    plainTitle: 'Total Surface Area of Individual Parts Before Trimming Intersections',
    category: 'geometry',
    unit: 'm²',
    shortHover:
      'Surface area of each standalone part (like the full fuselage cylinder or full wing box) before OpenVSP cuts away the hidden sections buried inside joints.',
    dreamWithUsQuick:
      'Helps engineers verify that internal components (like the cryo tank inside the fairing) sit cleanly inside the outer shell.',
    analogy:
      'Measuring every piece of LEGO before snapping them together — including the studs and sides that will end up hidden inside another brick.',
    explanation:
      'Unlike Wetted Area, Theoretical Area evaluates each component alone in space. Comparing Theo Area vs. Wet Area proves how tightly a fairing blends into the fuselage crown.',
    howCalculated:
      'Sum of triangle surface areas of each isolated OpenVSP Geom mesh prior to CSG intersection trimming.',
    formula: 'S_theo = Sum of All Triangle Areas of Standalone Geom',
    howToRead:
      'Always greater than or equal to Wet Area. A large gap between Theo and Wet Area on an internal cryogenic vessel confirms it is completely enclosed (or mostly enclosed) by the fuselage or fairing.',
    dreamWithUsRelevance:
      'In Dream With Us, comparing Theo vs. Wet Area verifies our CAD integrity: on the 767-300F, the internal LNG_Vessel has ~166 m² Theo Area and ~0 m² exposed Wet Area because the dorsal spine fairing encloses it cleanly.',
  },

  compgeom_theo_vol: {
    id: 'compgeom_theo_vol',
    term: 'Theo Vol (Theoretical Volume)',
    shortLabel: 'Raw Part Volume Before Joining',
    plainTitle: 'Isolated Enclosed Volume of Each Component Before Merging',
    category: 'geometry',
    unit: 'm³',
    shortHover:
      'Volume of each separate component measured independently before subtracting overlaps with parent parts.',
    dreamWithUsQuick:
      'Directly measures the gross volume of individual fuel vessels and fuselage hulls before blending.',
    analogy:
      'Checking how much water each separate bottle holds before nesting one inside a cooler.',
    explanation:
      'Theoretical Volume is useful for sizing individual vessels (like the 23 m AlLi-2195 dorsal tank or the twin 11.8 m MD-11F aft tanks) because internal vessels disappear from exterior Wet Volume once placed inside a fairing or cabin.',
    howCalculated:
      'Closed surface volume integral evaluated on each component independently before boolean union.',
    formula: 'V_theo = Standalone Enclosed Volume of Component',
    howToRead:
      'Use Theo Vol to verify internal tank sizing and individual wing/stabilizer structural volumes.',
    dreamWithUsRelevance:
      'Dream With Us tracks Theo Vol to verify cryogenic tank capacity targets: the OpenVSP visual POD has 52.34 m³ theoretical volume inside a fairing with 113.16 m³ trimmed wetted volume. Mission tank capacity uses a separate 24.3 m capsule with 58 mm MLI.',
  },

  parasite_drag_area: {
    id: 'parasite_drag_area',
    term: 'Parasite Drag Area (f)',
    shortLabel: 'Equivalent Drag Plate Size',
    plainTitle: 'Zero-Lift Drag Expressed as an Equivalent Flat Plate Facing the Wind',
    category: 'drag',
    unit: 'm²',
    shortHover:
      'The single easiest number for non-lift drag: imagine shrinking the entire streamlined plane into a flat square board held flat against the wind — f is that board’s area in m².',
    dreamWithUsQuick:
      'Tells us exactly how much extra pushing force (thrust & fuel) is spent just pushing the cryo fairing through the air at Mach 0.80.',
    analogy:
      'Even though a 55-meter Boeing 767 is huge, it is so sleek that pushing it through the sky at cruise speed feels like pushing a single 2 m × 2 m flat signboard (about 4.03 m²) sideways against the wind.',
    explanation:
      'Parasite drag is all the aerodynamic resistance that exists even if the wings weren’t generating lift — skin friction plus pressure wake from body thickness. OpenVSP’s ParasiteBuildUp computes f for every component and adds them up.',
    howCalculated:
      'For each component, multiply its Wetted Area (Swet) by its Form Factor (FF), Interference Factor (Q), and Skin Friction Coefficient (Cf), then sum across all parts.',
    formula: 'f = Sum( S_wet × FF × Q × C_f )   [units: m²]',
    howToRead:
      'Smaller is cleaner and slipperier! Every +0.10 m² added to f increases fuel burn at Mach 0.80 across a multi-hour transoceanic cargo flight.',
    dreamWithUsRelevance:
      'For Dream With Us, f is the cleanest apples-to-apples drag comparison across airframes. On the 767-300F, adding the dorsal cryo fairing increases f from 4.03 m² to 4.16 m² (+3.1%), proving the sleek conformal spine keeps parasite drag surprisingly modest.',
    liveSummary: (a) =>
      `Clean ${formatMetric(a.clean.parasite_drag.totals.f_m2, 4)} m² → LNG ${formatMetric(a.lng.parasite_drag.totals.f_m2, 4)} m² (${formatDeltaPct(a.clean.parasite_drag.totals.f_m2, a.lng.parasite_drag.totals.f_m2)})`,
  },

  cd0_form: {
    id: 'cd0_form',
    term: 'CD0 (Zero-Lift Drag Coefficient)',
    shortLabel: 'Drag Relative to Wing Size',
    plainTitle: 'Dimensionless Parasite Drag Normalized by Wing Reference Area',
    category: 'drag',
    unit: 'dimensionless',
    shortHover:
      'Total parasite drag area (f) divided by the wing area (Sref) so aircraft of completely different sizes can be compared fairly.',
    dreamWithUsQuick:
      'Provides the baseline zero-lift drag floor added to VSPAERO’s induced drag to find total cruise fuel burn.',
    analogy:
      'Like miles-per-gallon or drag-per-seat: dividing total drag area (f) by wing area (Sref) shows how clean the airplane’s aerodynamic packaging is regardless of whether it’s a smaller A300 or larger MD-11F.',
    explanation:
      'In aerodynamics, coefficients let engineers scale forces across altitudes and speeds. CD0 represents roughly half of a widebody airliner’s total drag at cruise (the other half is lift-induced drag CDi).',
    howCalculated:
      'Divide each component’s drag area f (or total f) by the wing reference planform area Sref.',
    formula: 'CD0 = f / S_ref',
    howToRead:
      'Typical widebody jets score around 0.014 to 0.017 (~140 to 170 “drag counts”). Lower is cleaner.',
    dreamWithUsRelevance:
      'Dream With Us feeds CD0 directly into mission-range models: on the 767-300F, CD0 only moves from 0.01417 to 0.01461 (~4.4 drag counts), helping preserve long-haul freighter range even with an external dorsal LNG spine.',
  },

  form_factor_ff: {
    id: 'form_factor_ff',
    term: 'FF (Form Factor)',
    shortLabel: 'Shape Thickness Penalty',
    plainTitle: 'Multiplier Capturing Pressure Drag from Body & Wing Thickness',
    category: 'drag',
    unit: 'multiplier (≥ 1.0)',
    shortHover:
      'A multiplier (always ≥ 1.0) showing how much extra pressure drag a 3D curved shape creates compared to a razor-thin flat sheet of metal with the exact same surface area.',
    dreamWithUsQuick:
      'Rewards slender, low-profile fairings (~1.08 FF) and penalizes stubby pods that cause higher pressure drag.',
    analogy:
      'A thick teardrop block and a paper-thin sheet of foil can have the same skin area, yet the thick block pushes air apart and leaves a low-pressure wake behind it — FF measures that extra push.',
    explanation:
      'OpenVSP calculates FF using classic empirical textbook equations: Hoerner / Torenbeek streamline-body fineness equations for fuselages & pods, and Shevell / Hoerner thickness-to-chord equations for wings & tails.',
    howCalculated:
      'Determined from body fineness ratio (Length / Diameter) for fuselages/pods, or airfoil thickness ratio (t/c) and sweep angle for wings.',
    formula: 'FF_wing ≈ 1 + 2·(t/c) + 60·(t/c)^4   |   FF_body ≈ 1 + 1.5/FR^1.5 + 7/FR^3',
    howToRead:
      '1.000 means zero thickness penalty. Long slim fuselages score ~1.05; thicker wings score ~1.25; stubby engine nacelles score ~1.35+.',
    dreamWithUsRelevance:
      'This explains WHY our Dream With Us dorsal fairing is shaped as a long 27.6 m conformal spine rather than a short, tall hump: stretching its length yields a modeled Form Factor of 1.0649, avoiding steep pressure-drag penalties at Mach 0.80.',
  },

  skin_friction_cf: {
    id: 'skin_friction_cf',
    term: 'Cf (Skin Friction Coefficient)',
    shortLabel: 'Air-to-Skin Rubbing Friction',
    plainTitle: 'Turbulent Boundary-Layer Friction Stress Along the Skin',
    category: 'drag',
    unit: 'dimensionless',
    shortHover:
      'Measures how strongly fast-moving air rubs along each square meter of skin at 37,000 ft cruise speed (Mach 0.80).',
    dreamWithUsQuick:
      'Explains why smooth painted composite fairings and longer runs help slightly lower friction per square meter.',
    analogy:
      'Like running your hand across ice vs. sandpaper: Cf is the aerodynamic "draggy-ness" per square meter of air sliding along the aluminum/composite boundary layer.',
    explanation:
      'Air near the aircraft skin slows down in a thin turbulent boundary layer. As air travels farther down a longer component (higher Reynolds number), the boundary layer thickens and the average friction stress per m² actually drops slightly.',
    howCalculated:
      'Calculated from each component’s Reynolds number (Re) and Mach 0.80 compressibility correction using OpenVSP’s explicit turbulent flat-plate curve (Schlichting / White-Christoph).',
    formula: 'C_f ≈ 0.455 / (log10(Re)^2.58 · (1 + 0.144·M²)^0.65)',
    howToRead:
      'Values around 0.0017–0.0025 at cruise altitude. Smaller components (shorter wing chords/stabilizers) have higher Cf than long fuselages.',
    dreamWithUsRelevance:
      'Shows engineers in Dream With Us that a longer fuselage spine (27.6 m) runs at a higher Reynolds number (~150M+) and lower per-unit Cf (~0.00198) than stubby wing pods.',
  },

  reynolds_number: {
    id: 'reynolds_number',
    term: 'Re (Reynolds Number)',
    shortLabel: 'Scale & Inertia Ratio',
    plainTitle: 'Ratio of Airflow Momentum to Air Viscosity Along Component Length',
    category: 'drag',
    unit: 'dimensionless',
    shortHover:
      'Measures how fast and large the airflow is relative to air stickiness — long fuselages hit 300+ million at cruise.',
    dreamWithUsQuick:
      'Grounds our Mach 0.80 / 11,278 m cruise drag build-up in real atmospheric air density and viscosity.',
    analogy:
      'Swimming through water vs. honey at giant vs. tiny scale: large jets moving at 236 m/s sit deep in the high-Reynolds turbulent regime.',
    explanation:
      'Reynolds number scales linearly with component characteristic length (fuselage length or Mean Aerodynamic Chord) and true airspeed Vinf, divided by kinematic viscosity at altitude.',
    howCalculated: 'Evaluated at standard atmosphere (11,278 m, 236.1 m/s) for each part’s reference length.',
    formula: 'Re = (ρ · V_inf · L_char) / μ',
    howToRead:
      'Higher Re slightly lowers turbulent Cf per square meter.',
    dreamWithUsRelevance:
      'Ensures every Clean vs. PCSSII-LNG drag estimate reflects real FL370 transonic cargo cruise physics rather than sea-level wind tunnel scaling.',
  },

  interference_q: {
    id: 'interference_q',
    id_note: undefined,
    term: 'Q (Interference Factor)',
    shortLabel: 'Corner Airflow Penalty',
    plainTitle: 'Junction Interference Drag Multiplier Where Parts Meet',
    category: 'drag',
    unit: 'multiplier',
    shortHover:
      'A multiplier (default 1.0 in OpenVSP baseline) accounting for messy corner airflow where a wing, pylon, or dorsal fairing meets the fuselage.',
    dreamWithUsQuick:
      'Remember our explicit engineering caveat: VLM/Parasite defaults assume Q = 1.0 cleanly blended joints, so real fairing corners need wind-tunnel/CFD margin.',
    analogy:
      'Water swirling faster and noisier around the corner where two walls meet than along a single flat wall.',
    explanation:
      'When two aerodynamic bodies intersect at an angle, their boundary layers collide. OpenVSP leaves Q = 1.0 unless explicitly overridden by wind-tunnel data.',
    howCalculated: 'Scalar multiplier applied per component in ParasiteBuildUp.',
    formula: 'f_component = S_wet × FF × Q × C_f',
    howToRead:
      'Q = 1.00 means zero extra junction penalty assumed. Real-world engine pylons and dorsal blends often test around Q = 1.03–1.10.',
    dreamWithUsRelevance:
      'Highlighted transparently in our single-source-of-truth docs: Dream With Us mission sizing should reserve a small Q > 1.0 CFD margin on the 767/A300 conformal dorsal fairing fillets before detailed structural freeze.',
  } as MetricGuideEntry & { id_note?: undefined },

  parasite_share: {
    id: 'parasite_share',
    term: 'Share (% Total Parasite Drag)',
    shortLabel: 'Drag Pie-Chart Slice',
    plainTitle: 'Each Component’s Percentage Share of Total Zero-Lift Drag',
    category: 'drag',
    unit: '%',
    shortHover:
      'Shows which parts of the airplane cause the biggest slice of zero-lift drag (typically ~35% fuselage, ~40% main wing, ~10% tails, ~10% engines).',
    dreamWithUsQuick:
      'Instantly spots whether the cryogenic fairing or wingtip dominates drag growth.',
    analogy:
      'Like a household budget breakdown showing what percentage of your electricity bill comes from AC vs. lighting.',
    explanation:
      'Divides each part’s equivalent drag area (f) by the aircraft total f so designers see immediately where drag reduction yields the biggest payoff.',
    howCalculated: 'Component f divided by Total Aircraft f, multiplied by 100.',
    formula: 'Share (%) = (f_component / f_total) × 100',
    howToRead:
      'Look at the Dorsal Fairing row: on the 767-300F LNG model it accounts for about 7.5% of modeled parasite drag.',
    dreamWithUsRelevance:
      'Proves to Dream With Us stakeholders that the main wing and base fuselage still govern ~75% of parasite drag, while the dorsal cryogenic housing stays a small, manageable single-digit slice.',
  },

  vspaero_lod: {
    id: 'vspaero_lod',
    term: 'VSPAERO L/Dw (Lift-to-Drag Ratio)',
    shortLabel: 'Aerodynamic Cruise Mileage',
    plainTitle: 'Wake Lift-to-Drag Ratio at Mach 0.80 — Aircraft Gliding Efficiency',
    category: 'aerodynamics',
    unit: 'ratio (higher = better)',
    shortHover:
      'The ratio of lifting-surface wake lift to wake drag at Mach 0.80, computed by VSPAERO. It excludes installed aircraft drag effects.',
    dreamWithUsQuick:
      'A matched lifting-surface comparison across all six variants. It is one input to aerodynamic review, not a complete aircraft range result.',
    analogy:
      'Like a fuel-economy comparison for lifting surfaces: a higher L/Dw means more modeled wake lift per unit of modeled wake drag under the same solver conditions.',
    explanation:
      'Calculated by OpenVSP’s VSPAERO thin-surface Vortex Lattice Method (VLM) solver across Angles of Attack (AoA) at Mach 0.80. "w" stands for Trefftz-plane far-field wake integration, which gives cleaner induced-drag accuracy than summing surface pressures alone.',
    howCalculated:
      'VSPAERO computes wake lift coefficient (CLw) and induced drag + parasite drag (CDw = CD0 + CDi_wake) in the far-field wake plane, then divides CLw / CDw.',
    formula: 'L/Dw = CL_w / CD_w',
    howToRead:
      'Higher is ALWAYS better! Widebody freighters typically peak around 18–21 in clean subsonic/transonic VLM cruise around AoA 2°–4°.',
    dreamWithUsRelevance:
      'The archived lifting-surface VLM L/Dw is a comparison metric. For the 767-300F, winglets change it from 21.37 to 22.00 at 2°; the MD-11F remains 21.71. The mission solver uses a separate installed-aircraft drag allowance.',
    liveSummary: (a) => {
      const c = a.clean.polar_m080.find((p) => Math.abs(p.aoa_deg - 2) < 0.05)?.lod_w ?? 0;
      const l = a.lng.polar_m080.find((p) => Math.abs(p.aoa_deg - 2) < 0.05)?.lod_w ?? 0;
      return `Clean ${c.toFixed(2)} → LNG ${l.toFixed(2)} (${formatDeltaPct(c, l)}) at AoA 2°`;
    },
  },

  vspaero_clw: {
    id: 'vspaero_clw',
    term: 'CLw (Wake Lift Coefficient)',
    shortLabel: 'Upward Wing Lifting Power',
    plainTitle: 'Dimensionless Lift Coefficient Integrated Across the Wake',
    category: 'aerodynamics',
    unit: 'dimensionless',
    shortHover:
      'Measures how much upward lift the wings generate at a given Angle of Attack and speed. Higher CLw lets a heavier plane fly at a lower pitch angle.',
    dreamWithUsQuick:
      'Shows how adding ADG-IV winglets preserves wing lift efficiency under heavy cryogenic tank weight.',
    analogy:
      'Like the upward push you feel sticking your flat hand out a car window and tilting it slightly upward.',
    explanation:
      'In cruise, total Lift must equal total Aircraft Weight (L = W). CLw increases nearly linearly as the nose pitches up (AoA increases) until wing stall.',
    howCalculated:
      'VSPAERO solves vortex circulation strengths across every wing & tail panel and integrates lift force normalized by dynamic pressure and Sref.',
    formula: 'CL_w = Lift / (0.5 · ρ · V² · S_ref)',
    howToRead:
      'Widebody jets typically cruise around CL = 0.45–0.55 (near AoA 2°–4°). Higher lift slope means less pitch-up needed for heavy payloads.',
    dreamWithUsRelevance:
      'Adding 2.2 m winglets (within the 52.12 m ADG IV span cap) on the Dream With Us LNG models strengthens tip loading, maintaining crisp CLw so freighter payload capacity isn’t compromised.',
  },

  vspaero_cdw: {
    id: 'vspaero_cdw',
    term: 'CDw (Total Wake Drag Coefficient)',
    shortLabel: 'Total Backward Resistance',
    plainTitle: 'Combined Friction + Shape + Lift-Induced Drag Coefficient',
    category: 'aerodynamics',
    unit: 'dimensionless',
    shortHover:
      'Total drag at each Angle of Attack combining zero-lift parasite drag (CD0) and lift-induced vortex drag (CDi). Lower CDw means less thrust and fuel required.',
    dreamWithUsQuick:
      'Tracks the exact drag delta between Clean Jet-A and PCSSII-LNG across every pitch angle from -2° to +8°.',
    analogy:
      'Your total cycling resistance against both wind hitting your jacket (CD0) and effort climbing a slope (CDi).',
    explanation:
      'As lift increases with Angle of Attack, wingtip vortices grow stronger and raise induced drag proportionally to CL². Adding winglets reduces induced drag, offsetting part of the dorsal fairing’s parasite drag!',
    howCalculated:
      'Sum of baseline parasite drag CD0 plus Trefftz-plane wake induced drag CDi computed by VSPAERO.',
    formula: 'CD_w = CD_0 + CL_w² / (π · AR · e)',
    howToRead:
      'Lower is better! Notice how closely the dashed blue LNG curve tracks the solid slate Clean curve.',
    dreamWithUsRelevance:
      'Proves quantitatively for Dream With Us that combining a conformal dorsal fairing with 2.2 m winglets keeps total Mach 0.80 cruise drag within a tiny margin of legacy cargo jets.',
  },

  aoa_deg: {
    id: 'aoa_deg',
    term: 'AoA (Angle of Attack, deg)',
    shortLabel: 'Nose Tilt Into Airflow',
    plainTitle: 'Pitch Angle Between Aircraft Wing Chord and Oncoming Wind',
    category: 'aerodynamics',
    unit: 'degrees (°)',
    shortHover:
      'How many degrees the aircraft’s nose is tilted upward relative to the oncoming airflow (-2° to +10° in our cruise sweeps). Commercial jets normally cruise near +2°.',
    dreamWithUsQuick:
      'Lets us inspect performance across light cruise (0°–2°) up to heavy-weight climb/initial cruise (4°–6°).',
    analogy:
      'Tilting a kite slightly upward against the breeze so wind pushes underneath it.',
    explanation:
      'We sweep AoA from -2° to +10° in 2° steps at Mach 0.80 so engineers see the full cruise operating envelope rather than a single lucky point.',
    howCalculated: 'Prescribed freestream inflow angle input to VSPAERO.',
    howToRead:
      '2° is our headline cruise benchmark, while 4° shows heavier gross weight cruise behavior.',
    dreamWithUsRelevance:
      'Heavy cryogenic fuel structures and thermal insulation shift aircraft weight and center of gravity across flight; checking the full -2°..+10° polar ensures Dream With Us jets stay efficient from takeoff climb to top-of-descent.',
  },

  flight_conditions: {
    id: 'flight_conditions',
    term: 'Mach 0.80 / Altitude 11,278 m / Sref',
    shortLabel: 'Cruise Wind-Tunnel Conditions',
    plainTitle: 'Standard Transonic Widebody Cargo Cruise Reference State',
    category: 'design',
    unit: 'FL370 / M 0.80',
    shortHover:
      'Simulated cruise flight at 37,000 ft (11,278 m), Mach 0.80 (236.1 m/s true airspeed), and each aircraft’s reference wing planform area (Sref).',
    dreamWithUsQuick:
      'Tests every Dream With Us freighter at real transoceanic cargo airline cruise speed and altitude.',
    analogy:
      'Setting the exact wind speed, air pressure, and temperature inside a virtual wind tunnel so all three planes face identical cruise weather.',
    explanation:
      'Note that VSPAERO thin-surface VLM models subsonic/Prandtl-Glauert linearized flow at M 0.80 without nonlinear transonic shock-wave drag (documented transparently across our specs).',
    howCalculated:
      'ISA atmospheric density & viscosity at 11,278 m combined with Mach 0.80 speed of sound.',
    formula: 'V_inf = Mach × a(11,278 m) ≈ 0.80 × 295.1 m/s ≈ 236.1 m/s',
    howToRead:
      'All three candidate airframes are normalized against their own true wing Sref.',
    dreamWithUsRelevance:
      'Standardizes the Dream With Us trade study so airlines can compare 767-300F, A300F4-600R, and MD-11F side by side at real cargo cruise altitude.',
  },

  adg_iv_bounds: {
    id: 'adg_iv_bounds',
    term: 'FAA ADG IV Airport Limits',
    shortLabel: 'Airport Gate & Taxiway Envelope',
    plainTitle: 'FAA AC 150/5300-13B Airplane Design Group IV Physical Size Limits',
    category: 'design',
    unit: 'meters (m)',
    shortHover:
      'Strict FAA airport compatibility ceiling: wingspan under 52.12 m (171 ft) and tail height under 18.29 m (60 ft) so upgraded cargo jets still fit existing gates and taxiways.',
    dreamWithUsQuick:
      'Stops our winglets and dorsal tanks from disqualifying the converted fleet from existing cargo hubs.',
    analogy:
      'Making sure your upgraded camper van still fits inside standard highway lanes and parking garages.',
    explanation:
      'Airports build taxiways, gates, and hangars around FAA Airplane Design Groups. Jumping from Group IV (>52.12 m) to Group V forces expensive airport slot restrictions.',
    howCalculated:
      'Automated Python validator rule checks every airframe’s OpenVSP TotalProjectedSpan (< 52.12 m) and maximum tail Z height (< 18.29 m).',
    formula: 'Wingspan < 52.12 m (171 ft)  AND  Tail Height < 18.29 m (60 ft)',
    howToRead:
      '767-300F LNG spans 48.51 m (3.61 m margin); A300F LNG spans 45.76 m; MD-11F hits 51.98 m (right inside the 52.12 m Group IV ceiling!).',
    dreamWithUsRelevance:
      'Core economic constraint of Dream With Us: fleet operators can drop PCSSII-LNG freighters straight into existing Group IV cargo ramps without paying Group V airport infrastructure fees.',
  },

  tank_architecture: {
    id: 'tank_architecture',
    term: 'Cryogenic Tank Architecture',
    shortLabel: 'Where Cold LNG Fuel Lives',
    plainTitle: 'Dorsal Conformal Spine vs. Twin Internal Aft Cylinders',
    category: 'design',
    unit: 'architecture',
    shortHover:
      'Two competing ways to store bulky -162 °C liquid methane: a streamlined rooftop dorsal spine fairing (767/A300) that keeps 100% cargo floor space, or twin internal aft tanks (MD-11F) that preserve clean exterior aerodynamics.',
    dreamWithUsQuick:
      'The central engineering trade study of Dream With Us: cargo volume vs. aerodynamic wetted drag.',
    analogy:
      'Putting a sleek aerodynamic roof-box on an SUV so the trunk stays 100% empty for luggage (Dorsal Spine), vs. folding down the back row inside a van so exterior fuel mileage stays unchanged (Internal Aft Tanks).',
    explanation:
      'Cryogenic AlLi-2195 double-walled vacuum/MLI pressure vessels cannot be tucked inside thin wings like liquid Jet-A fuel. Our study models both strategies in full 3D.',
    howCalculated:
      'Validated against PodGeometryRule (L / FineRatio clearance, structural thickness, and hull clearance inside fairing or fuselage).',
    howToRead:
      'Inspect both layouts directly in 3D using Cutaway mode in the 3D VSP3 Viewer!',
    dreamWithUsRelevance:
      'Reveals why Dream With Us evaluates three widebody freighters: twin-engine 767/A300 carry fuel externally on the crown (+1–1.4% cruise drag, full pallet capacity), while trijet MD-11F carries twin internal cylinders inside its larger 6.02 m aft barrel (-0.05% cruise drag, reduced aft pallet positions).',
  },

  vsp3_cad: {
    id: 'vsp3_cad',
    term: 'OpenVSP .vsp3 Parametric CAD',
    shortLabel: 'Live 3D Engineering Geometry',
    plainTitle: 'Native OpenVSP Version 5 XML Geometry Assembly',
    category: 'design',
    unit: 'Geom tree',
    shortHover:
      'Live browser-parsed 3D geometry tree built directly from OpenVSP’s parametric cross-sections (fuselages, NACA 4-series wings, pods, and internal cryo vessels).',
    dreamWithUsQuick:
      'Guarantees the 3D aircraft you inspect matches the exact numbers in every drag and polar table.',
    analogy:
      'Instead of an artist sketching a generic plane, this draws the real mathematical blueprint directly from the aerodynamic solver file.',
    explanation:
      'Every model is generated deterministically from config/<airframe>/spec.json and exported into models/*.vsp3, then analyzed by OpenVSP CompGeom and VSPAERO.',
    howCalculated:
      'Parsed client-side from XML <Vehicle>/<Geom> nodes and lofted with monotone Hermite splines and NACA 4-series airfoil sections.',
    howToRead:
      'Click any part in the 3D Viewer to see its exact OpenVSP dimensions, Wetted Area, and Parasite Drag Share.',
    dreamWithUsRelevance:
      'Provides full auditability for Dream With Us — every chart number traces directly back to a real 3D parametric surface you can rotate, slice open (Cutaway), and explode.',
  },

  spanwise_load: {
    id: 'spanwise_load',
    term: 'Spanwise Lift Distribution',
    shortLabel: 'Wing Load From Root to Tip',
    plainTitle: 'How Lift Is Shared Along the Wingspan (Prandtl Lifting-Line)',
    category: 'aerodynamics',
    unit: 'c·Cl / (MAC·CL)',
    shortHover:
      'Compares the wing’s actual lift load from centerline to wingtip against the ideal minimum-drag elliptical distribution.',
    dreamWithUsQuick:
      'Checks whether winglets and wing taper spread lift smoothly without overloading the outer wingtip into premature stall.',
    analogy:
      'Like checking whether weight is balanced evenly along a bridge beam instead of concentrating too heavily near the ends.',
    explanation:
      'Solved directly from the wing sections inside any .vsp3 file using classical Prandtl lifting-line Fourier collocation (18 odd symmetric harmonics).',
    howCalculated:
      'Solves the coupled downwash linear system across cosine-spaced half-span stations using local chord, twist, and compressibility-adjusted lift slope.',
    formula: 'Σ A_n · sin(nθ) · [μ(θ)·n + sin(θ)] = μ(θ)·sin(θ)·(α − α_0 + α_twist)',
    howToRead:
      'A curve hugging the dashed ideal ellipse minimizes induced drag; the peak local Cl(y) marker highlights where stall begins first.',
    dreamWithUsRelevance:
      'Lets reviewers verify instantly how ADG-IV winglet extensions shift outer-panel loading while staying inside the 52.12 m span cap.',
  },

  oswald_e: {
    id: 'oswald_e',
    term: 'Oswald Span Efficiency (e)',
    shortLabel: 'Vortex Drag Efficiency',
    plainTitle: 'How Closely Wing Lift Efficiency Matches an Ideal Ellipse',
    category: 'aerodynamics',
    unit: '0 – 1.0',
    shortHover:
      'A score near 1.0 means the wing generates lift with minimal wasted wingtip vortex drag.',
    dreamWithUsQuick:
      'Quantifies the aerodynamic payoff of adding winglets or refining wing taper.',
    analogy:
      'Like an energy-efficiency star rating strictly for how cleanly the wings slice upward without churning extra swirl behind them.',
    explanation:
      'Computed from the higher-order odd Fourier terms (n > 1) of the lifting-line circulation solve.',
    howCalculated:
      'Derived from the ratio of higher-order odd harmonic coefficients (A_3, A_5, …) to the fundamental elliptical mode A_1, plus an optional Whitcomb winglet effective-AR correction.',
    formula: 'e = 1 / (1 + Σ_{n>1} n·(A_n / A_1)²)',
    howToRead:
      'Typical swept transport wings score around 0.80–0.92; an exact flat elliptic wing approaches 1.00.',
    dreamWithUsRelevance:
      'Directly links wingtip geometry to induced drag CDi = CL² / (π·AR·e).',
  },

  breguet_range: {
    id: 'breguet_range',
    term: 'Breguet Jet Range',
    shortLabel: 'Preliminary Flight Range',
    plainTitle: 'Constant-Cruise Range & Fuel-Burn Estimate Across Fuels',
    category: 'design',
    unit: 'nm / km',
    shortHover:
      'Classic aerospace equation turning cruise L/D, fuel energy density, TSFC, and fuel fraction into estimated mission distance.',
    dreamWithUsQuick:
      'Translates small drag differences directly into nautical miles and tonnes of CO₂ per flight.',
    analogy:
      'Like multiplying a car’s highway mpg by how many gallons fit in the tank — accounting for the car getting lighter as fuel burns off.',
    explanation:
      'Supports Jet-A1, cryogenic LNG, SAF 50/50 blend, and LH₂ presets with editable fuel volume, dry mass, and TSFC.',
    howCalculated:
      'Integrates cruise endurance and range using the natural log of initial-to-final mass ratio multiplied by cruise velocity and L/D divided by specific fuel consumption.',
    formula: 'R = (V / (g · TSFC)) · (L/D) · ln(W_initial / W_final)',
    howToRead:
      'Preliminary sizing estimate only — omits climb, descent, diversion reserves, and winds.',
    dreamWithUsRelevance:
      'Allows immediate side-by-side range and CO₂/t·km comparisons between Clean Jet-A1 baselines and PCSSII-LNG retrofits.',
  },

  payload_range: {
    id: 'payload_range',
    term: 'Payload-Range Envelope',
    shortLabel: 'Cargo vs. Distance Trade',
    plainTitle: 'Maximum Cargo Weight Across Short, Harmonic, and Ferry Missions',
    category: 'design',
    unit: 't vs. nm',
    shortHover:
      'Shows the four classic operating corners: Max Payload, Harmonic Range, Max Fuel Range, and zero-payload Ferry Range.',
    dreamWithUsQuick:
      'Clarifies the true freighter trade-off when cryogenic tank volume competes with cargo weight and MTOW.',
    analogy:
      'Like a moving truck’s trade chart: carry full furniture a short distance, or trade some boxes for extra fuel drums to cross the country.',
    explanation:
      'Plotted inside Drag → Mission & Range from your editable OEW, payload, tank volume, and Breguet range parameters.',
    howCalculated:
      'Evaluates Breguet range at max payload up to MTOW (Harmonic), max tank volume with remaining MTOW payload (Max Fuel), and zero-payload full-tank (Ferry).',
    howToRead:
      'Every point beneath the blue curve is a feasible preliminary payload-range mission.',
    dreamWithUsRelevance:
      'Highlights why dorsal-spine LNG freighters protect main-deck pallet weight while internal tanks consume cargo volume.',
  },

  drag_divergence_mdd: {
    id: 'drag_divergence_mdd',
    term: 'Drag-Divergence Mach (M_dd)',
    shortLabel: 'Transonic Shock Onset',
    plainTitle: 'Speed Where Compressible Wave Drag Begins Rising Steeply',
    category: 'aerodynamics',
    unit: 'Mach',
    shortHover:
      'Empirical Korn-equation estimate of the Mach number where transonic shock waves trigger sharp drag rise.',
    dreamWithUsQuick:
      'Flags high-Mach risk honestly because potential VLM solvers omit nonlinear shock-wave drag.',
    analogy:
      'Like a boat’s hull speed where water piles up into a tall bow wave requiring dramatically more power to push faster.',
    explanation:
      'Uses wing quarter-chord sweep, average thickness-to-chord (t/c), cruise CL, and airfoil technology factor (κA).',
    howCalculated:
      'Applies the empirical Korn equation (Mason 1990 form) to area-weighted wing sweep and t/c, paired with Lock’s 4th-power wave-drag rise rule above M_crit.',
    formula: 'M_dd = κA / cos(Λ) − (t/c) / cos²(Λ) − CL / (10 · cos³(Λ))',
    howToRead:
      'Positive margin (+0.04 or higher) indicates clean subcritical/mild cruise; negative margin flags wave-drag rise risk.',
    dreamWithUsRelevance:
      'Checks whether cruising widebody freighters at Mach 0.80 stays safely below shock-induced fuel penalties.',
  },

  static_margin: {
    id: 'static_margin',
    term: 'Static Margin (SM)',
    shortLabel: 'Pitch Stability Cushion',
    plainTitle: 'Distance Between Center of Gravity and Neutral Point (% MAC)',
    category: 'design',
    unit: '% MAC',
    shortHover:
      'Positive values (5–15% MAC) mean the airplane naturally pitches back toward level flight after a gust.',
    dreamWithUsQuick:
      'Verifies that adding heavy dorsal or aft cryogenic LNG tanks keeps the aircraft balanced and controllable.',
    analogy:
      'Like a weathervane or badminton shuttlecock: keeping the heavy nose ahead of the tail fins makes it fly straight on its own.',
    explanation:
      'Estimated from component volume/area centroids, editable Class-I mass fractions, fuel load, and horizontal tail volume coefficient.',
    howCalculated:
      'Computes mass-weighted longitudinal CG across all parsed components, fuel, and payload, then subtracts it from the Raymer neutral point normalized by wing MAC.',
    formula: 'SM = (x_NP − x_CG) / MAC × 100%',
    howToRead:
      '5–15%: healthy positive stability · 0–5%: relaxed FBW margin · <0%: statically unstable · >20%: high trim drag.',
    dreamWithUsRelevance:
      'Flags aft-CG shifts on twin-internal-tank designs immediately via an interactive loading slider.',
  },

  tail_volume: {
    id: 'tail_volume',
    term: 'Tail Volume Coefficients (Vh, Vv)',
    shortLabel: 'Tail Authority Sizing',
    plainTitle: 'Raymer Non-Dimensional Horizontal & Vertical Stabilizer Sizing Ratios',
    category: 'design',
    unit: 'dimensionless',
    shortHover:
      'Measures how much leverage (area × moment arm) the horizontal and vertical tails provide relative to the main wing.',
    dreamWithUsQuick:
      'Checks quickly whether an uploaded or modified airframe has properly sized stabilizers.',
    analogy:
      'Like comparing the size and handle length of a boat’s rudder against the length of the hull.',
    explanation:
      'Normalized against wing area × MAC for pitch (Vh) and wing area × span for yaw (Vv).',
    howCalculated:
      'Measures horizontal/vertical tail areas and quarter-chord moment arms directly from parsed Wing geometry nodes relative to the main wing aerodynamic center.',
    formula: 'V_h = (S_h · L_h) / (S_w · MAC)   |   V_v = (S_v · L_v) / (S_w · b)',
    howToRead:
      'Typical subsonic transport bands: Vh = 0.50–1.00, Vv = 0.04–0.09.',
    dreamWithUsRelevance:
      'Powers the automated sweet-spot diagnostics inside Explorer → Envelope.',
  },

  pareto_frontier: {
    id: 'pareto_frontier',
    term: 'Pareto Frontier',
    shortLabel: 'Best Trade-Off Curve',
    plainTitle: 'Set of Non-Dominated Designs Across Competing Objectives',
    category: 'design',
    unit: 'multi-objective',
    shortHover:
      'Connects every aircraft where you cannot improve one metric (like drag) without sacrificing another (like volume).',
    dreamWithUsQuick:
      'Instantly isolates winning concepts when comparing built-in freighters alongside uploaded .vsp3 variants.',
    analogy:
      'Like filtering a laptop comparison chart down to only the models that aren’t simultaneously heavier AND more expensive than another option.',
    explanation:
      'Evaluated dynamically in Explorer → Compare All across any pair of geometry, drag, or L/D metrics.',
    howCalculated:
      'Runs pairwise dominance testing across all loaded models for the chosen minimize/maximize objective pair and connects non-dominated designs in sorted order.',
    howToRead:
      'Cobalt dots on the dashed line are Pareto-optimal; grey dots are dominated by at least one superior alternative.',
    dreamWithUsRelevance:
      'Turns multi-model freighter comparisons into clear executive trade decisions.',
  },

  residual_audit: {
    id: 'residual_audit',
    term: 'Solver Residual Audit',
    shortLabel: 'Estimate vs. OpenVSP Check',
    plainTitle: 'Component-by-Component Verification Against OpenVSP Solver CSVs',
    category: 'drag',
    unit: 'Δ % / Δ counts',
    shortHover:
      'Compares the fast browser geometry estimator directly against authoritative OpenVSP CompGeom and ParasiteBuildUp outputs.',
    dreamWithUsQuick:
      'Builds transparent engineering trust by revealing exact agreement and flagging intersection overlaps.',
    analogy:
      'Checking a quick mental tip estimate against the printed restaurant receipt line by line.',
    explanation:
      'Aggregates duplicate symmetric OpenVSP rows safely and reports wetted area Δ%, drag area f Δ%, and CD0 Δcounts.',
    howCalculated:
      'Sums component rows with identical names from both solver CSVs and the browser estimator, then computes percentage differences and drag-count residuals.',
    howToRead:
      'Small deltas (<5%) confirm close Hoerner/Schlichting fidelity; flagged rows (>15%) typically reflect boolean intersections.',
    dreamWithUsRelevance:
      'Proves quantitatively where fast in-browser What-If previews agree with OpenVSP 3.57.1 and when to run a full local solve.',
  },
};

export const METRIC_GUIDE_LIST: readonly MetricGuideEntry[] = Object.values(METRIC_GLOSSARY);
