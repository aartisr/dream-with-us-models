import { useMemo } from 'react';
import { Printer, X } from 'lucide-react';
import { BlueprintView } from './BlueprintView';
import type { ModelVariantData } from '../types/aero';
import type { ParsedVsp3Model } from '../types/vsp3';
import { formatMetric } from '../utils/aeroMath';
import type { CertificationRulePack } from '../utils/certificationRules';
import { evaluateRulePack } from '../utils/certificationRules';
import { evaluateSweetSpots } from '../utils/geometryOptimizer';
import { analyzeStability, MASS_PRESETS } from '../utils/stabilityAnalyzer';

interface DesignReviewReportProps {
  open: boolean;
  onClose: () => void;
  title: string;
  provenance: string;
  fileName: string;
  variant: ModelVariantData;
  model: ParsedVsp3Model | null;
  rulePack: CertificationRulePack;
  lodLabel: string;
  snapshotUrl?: string | null;
}

/**
 * Clean 2-page A4/Letter executive Design Review report rendered using browser print CSS
 * (zero heavy PDF dependencies; crisp native vector text & SVG).
 */
export function DesignReviewReport({
  open,
  onClose,
  title,
  provenance,
  fileName,
  variant,
  model,
  rulePack,
  lodLabel,
  snapshotUrl = null,
}: DesignReviewReportProps) {
  const ruleEval = useMemo(() => {
    if (!model) return null;
    return evaluateRulePack(rulePack, {
      spanM: model.bbox.yLen,
      heightM: model.bbox.zLen,
      lengthM: model.bbox.xLen,
    });
  }, [model, rulePack]);

  const sweetSpots = useMemo(() => {
    if (!model) return null;
    const preset =
      model.bbox.xLen < 12 ? MASS_PRESETS[3] : model.bbox.xLen < 35 ? MASS_PRESETS[2] : MASS_PRESETS[0];
    const stab = analyzeStability(model, preset);
    return {
      stab,
      opt: evaluateSweetSpots({
        model,
        mach: variant.parasite_drag.conditions.mach,
        totalSwetM2: variant.comp_geom.totals.wet_area_m2,
        sRefM2: variant.parasite_drag.conditions.s_ref_m2,
        stability: stab,
      }),
    };
  }, [model, variant]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/50 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Design review executive report"
    >
      {/* Screen-only toolbar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3 print:hidden">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Design Review Report (Print / PDF)</h2>
          <p className="text-xs text-slate-500">
            Use your browser print dialog to save as a vector PDF.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 preview sheet */}
      <div className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
        <div className="mx-auto max-w-[820px] space-y-6 rounded-xl bg-white p-8 shadow-lg print:max-w-none print:rounded-none print:shadow-none">
          {/* Page 1: Executive Summary */}
          <div className="space-y-6">
            <header className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                  OpenVSP Studio · Design Review Packet
                </div>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
                <div className="mt-1 text-xs text-slate-500">
                  {provenance} · <span className="font-mono">{fileName}</span>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-500 tabular-nums">
                <div>{new Date().toISOString().slice(0, 10)}</div>
                <div>
                  Mach {variant.parasite_drag.conditions.mach.toFixed(2)} ·{' '}
                  {formatMetric(variant.parasite_drag.conditions.altitude_m, 0)} m
                </div>
              </div>
            </header>

            <section className="grid grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Wetted Area</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {formatMetric(variant.comp_geom.totals.wet_area_m2, 1)} m²
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Wet Volume</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {formatMetric(variant.comp_geom.totals.wet_vol_m3, 1)} m³
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Drag Area f</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {variant.parasite_drag.totals.f_m2.toFixed(3)} m²
                </div>
                <div className="font-mono text-[10px] text-slate-500">
                  CD0 {variant.parasite_drag.totals.cd0_form.toFixed(5)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Cruise L/D</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {lodLabel}
                </div>
              </div>
            </section>

            {ruleEval && (
              <section className="rounded-lg border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>{rulePack.label} Envelope Compliance</span>
                  <span className={ruleEval.allPass ? 'text-emerald-700' : 'text-red-700'}>
                    {ruleEval.allPass ? 'PASS' : 'EXCEEDS LIMIT'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 text-xs font-mono tabular-nums text-slate-700">
                  {ruleEval.axes.map((ax) => (
                    <div key={ax.axis}>
                      <span className="font-sans text-slate-500">{ax.label}: </span>
                      {ax.actualM.toFixed(2)} m{ax.limitM !== null ? ` / ${ax.limitM.toFixed(2)} m` : ''}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {snapshotUrl && (
              <section className="space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  3D Isometric Snapshot
                </h3>
                <div className="overflow-hidden rounded-lg border border-slate-200 bg-[#eef2f7]">
                  <img
                    src={snapshotUrl}
                    alt={`${title} 3D isometric snapshot`}
                    className="max-h-56 w-full object-contain"
                  />
                </div>
              </section>
            )}

            {model && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Orthographic 3-View Engineering Blueprint
                </h3>
                <BlueprintView model={model} rulePack={rulePack} />
              </section>
            )}

            {sweetSpots && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Key Aerodynamic &amp; Stability Observations
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {sweetSpots.opt.recommendations.map((r) => (
                    <li key={r.id} className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
                      <span className="font-semibold text-slate-900">{r.title}: </span>
                      {r.detail}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Page 2: Technical Component Tables */}
          <div className="border-t border-slate-200 pt-6 space-y-4 print:break-before-page print:border-t-0">
            <h2 className="text-sm font-semibold text-slate-900">
              Parasite Drag &amp; Component Buildup Appendix
            </h2>
            <table className="w-full text-left text-[11px] border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-500">
                  <th className="py-1.5 pr-2">Component</th>
                  <th className="py-1.5 px-2 text-right">Swet (m²)</th>
                  <th className="py-1.5 px-2 text-right">FF</th>
                  <th className="py-1.5 px-2 text-right">Cf</th>
                  <th className="py-1.5 px-2 text-right">f (m²)</th>
                  <th className="py-1.5 pl-2 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {variant.parasite_drag.components.map((c, idx) => (
                  <tr key={`${c.name}-${idx}`}>
                    <td className="py-1.5 pr-2 font-sans font-medium text-slate-800">{c.name}</td>
                    <td className="py-1.5 px-2 text-right">{formatMetric(c.s_wet_m2, 1)}</td>
                    <td className="py-1.5 px-2 text-right">{c.ff.toFixed(3)}</td>
                    <td className="py-1.5 px-2 text-right">{c.cf.toFixed(5)}</td>
                    <td className="py-1.5 px-2 text-right">{c.f_m2.toFixed(4)}</td>
                    <td className="py-1.5 pl-2 text-right">{c.pct_total.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <footer className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 leading-relaxed">
              Provenance note: Archive/overlay values come directly from OpenVSP solver CSV/polar files.
              Client-side geometry estimates use Schlichting turbulent Cf, OpenVSP 3.57.1 Hoerner form factors,
              and preliminary Class-I stability approximations.
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
