import { Link } from '@tanstack/react-router';
import type { AirframeRecord } from '../types/aero';
import { formatArchitectureLabel, formatMetric } from '../utils/aeroMath';
import { InfoExplainer } from './InfoExplainer';

interface DimensionsPanelProps {
  airframe: AirframeRecord;
  airframeId?: string;
}

const DIM_LABELS: Record<string, { label: string; hint: string; unit?: string }> = {
  fuselage_length_m: {
    label: 'Fuselage Length',
    hint: 'Nose-to-tail body length limiting maximum dorsal fairing stretch',
    unit: 'm',
  },
  fuselage_width_m: {
    label: 'Fuselage Outer Width',
    hint: 'Maximum cabin barrel width available for cargo pallets or internal tanks',
    unit: 'm',
  },
  fuselage_height_m: {
    label: 'Fuselage Outer Height',
    hint: 'Vertical cabin cross-section height',
    unit: 'm',
  },
  wingspan_clean_m: {
    label: 'Baseline Wingspan',
    hint: 'Tip-to-tip wing width before PCSSII-LNG winglet retrofit',
    unit: 'm',
  },
  wingspan_with_winglets_m: {
    label: 'Wingspan (with Winglets)',
    hint: 'Tip-to-tip wing width including canted drag-reducing winglets',
    unit: 'm',
  },
  wingspan_adg_iv_limit_m: {
    label: 'FAA ADG IV Wingspan Cap',
    hint: 'Strict 52.12 m (171 ft) ceiling required to park at existing cargo gates',
    unit: 'm',
  },
  tail_height_m: {
    label: 'Vertical Tail Height',
    hint: 'Ground-to-fin-tip height (must stay under 18.29 m FAA ADG IV limit)',
    unit: 'm',
  },
  s_ref_m2: {
    label: 'Reference Wing Area (Sref)',
    hint: 'Planform wing area used to normalize all lift and drag coefficients',
    unit: 'm²',
  },
  wing_sweep_c4_deg: {
    label: 'Quarter-Chord Wing Sweep',
    hint: 'Backward wing angle enabling Mach 0.80 transonic cruise',
    unit: 'deg',
  },
  wing_dihedral_deg: {
    label: 'Wing Dihedral Angle',
    hint: 'Upward wing tilt providing natural roll stability',
    unit: 'deg',
  },
  source: {
    label: 'Published Reference Source',
    hint: 'OEM Airport Planning Manual or Type Certificate datasheet',
  },
};

/**
 * Displays published ADG IV macro dimensions in plain English alongside Dream With Us design rules.
 */
export function DimensionsPanel({ airframe, airframeId }: DimensionsPanelProps) {
  return (
    <section id="dimensions" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              <InfoExplainer
                metricId="adg_iv_bounds"
                label="Physical Size & Airport Gate Limits (FAA ADG IV)"
                airframeId={airframeId}
              />
            </h2>
            <p className="text-xs text-slate-500">
              Every Dream With Us retrofit must stay inside Group IV taxiways (&lt; 52.12 m span,
              &lt; 18.29 m tail height).
            </p>
          </div>
          <InfoExplainer
            metricId="tank_architecture"
            label={formatArchitectureLabel(airframe.tank_architecture)}
            airframeId={airframeId}
            align="right"
            compact
            className="text-xs font-medium text-blue-700"
          />
        </div>

        <dl className="divide-y divide-slate-100 text-xs">
          {Object.entries(airframe.published_macro_dims).map(([key, val]) => {
            const meta = DIM_LABELS[key];
            const displayLabel = meta?.label ?? key;
            const formattedVal =
              typeof val === 'number'
                ? `${formatMetric(val, 2)}${meta?.unit ? ` ${meta.unit}` : ''}`
                : String(val);

            return (
              <div key={key} className="flex flex-wrap items-start justify-between gap-2 py-2.5 sm:gap-4">
                <dt className="min-w-0 space-y-0.5">
                  <div className="font-medium text-slate-800">{displayLabel}</div>
                  {meta?.hint && <div className="text-[11px] text-slate-500">{meta.hint}</div>}
                </dt>
                <dd className="max-w-full break-words text-right font-mono tabular-nums text-slate-900 sm:max-w-xs">
                  {formattedVal}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      <div id="workflow" className="min-w-0 space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              How Every Number Is Built &amp; Audited
            </h2>
            <p className="text-xs text-slate-500">
              No hand-typed figures — all charts, areas, and 3D CAD meshes come from one deterministic
              pipeline.
            </p>
          </div>
          <Link
            to="/guide"
            search={{ airframe: airframeId }}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Full Design Guide →
          </Link>
        </div>

        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            Every airframe geometry and analysis output is declared in{' '}
            <code className="text-slate-900">config/&lt;id&gt;/spec.json</code>, executed through
            OpenVSP&apos;s <InfoExplainer metricId="compgeom_wet_area" label="CompGeom" airframeId={airframeId} compact />
            , <InfoExplainer metricId="parasite_drag_area" label="ParasiteBuildUp" airframeId={airframeId} compact />, and{' '}
            <InfoExplainer metricId="vspaero_lod" label="VSPAERO" airframeId={airframeId} compact /> solvers, and
            packaged cleanly into this dashboard.
          </p>
          <div className="space-y-1.5 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">
            <div>make validate      # Config, ADG IV, continuity &amp; clearance checks</div>
            <div>make sync-scripts  # Regenerate .vspscript builders from config/</div>
            <div>make export        # Export dist/aero_bundle.json atomically</div>
            <div>make test          # Run Python unit &amp; integration test suite</div>
          </div>
          <p className="text-slate-500">
            Clean model ID: <span className="font-mono text-slate-700">{airframe.clean.prefix}</span>
            <span className="mx-2 text-slate-300">·</span>
            LNG model ID: <span className="font-mono text-slate-700">{airframe.lng.prefix}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
