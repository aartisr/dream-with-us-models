import type { AirframeRecord } from '../types/aero';
import { formatArchitectureLabel, formatMetric } from '../utils/aeroMath';

interface DimensionsPanelProps {
  airframe: AirframeRecord;
}

/**
 * Displays published ADG IV macro dimensions and config-driven CLI workflow.
 */
export function DimensionsPanel({ airframe }: DimensionsPanelProps) {
  return (
    <section id="dimensions" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Published Macro Dimensions & ADG IV Bounds
          </h2>
          <span className="text-xs text-slate-500">
            {formatArchitectureLabel(airframe.tank_architecture)}
          </span>
        </div>
        <dl className="divide-y divide-slate-100 text-xs">
          {Object.entries(airframe.published_macro_dims).map(([key, val]) => (
            <div key={key} className="flex items-start justify-between gap-4 py-2">
              <dt className="font-mono text-slate-500">{key}</dt>
              <dd className="text-right font-mono tabular-nums text-slate-900 max-w-sm">
                {typeof val === 'number' ? formatMetric(val, 2) : String(val)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div id="workflow" className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Config-Driven Pipeline & Artifacts
        </h2>
        <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <p>
            Every airframe geometry and analysis output is declared in{' '}
            <code className="text-slate-900">config/&lt;id&gt;/spec.json</code> and executed
            through the modular <code className="text-slate-900">dwu_models</code> package.
          </p>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 space-y-1.5">
            <div>make validate      # Config, ADG IV, continuity & clearance checks</div>
            <div>make sync-scripts  # Regenerate .vspscript builders from config/</div>
            <div>make export        # Export dist/aero_bundle.json atomically</div>
            <div>make test          # Run Python unit & integration test suite</div>
          </div>
          <p className="text-slate-500">
            Clean prefix: <span className="font-mono text-slate-700">{airframe.clean.prefix}</span>
            <span className="mx-2 text-slate-300">·</span>
            LNG prefix: <span className="font-mono text-slate-700">{airframe.lng.prefix}</span>
          </p>
        </div>
      </div>
    </section>
  );
}
