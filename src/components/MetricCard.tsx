import { Link } from '@tanstack/react-router';
import type { MetricId } from '../data/metricGlossary';
import { InfoExplainer } from './InfoExplainer';

interface MetricCardProps {
  label: string;
  plainSubtitle?: string;
  metricId?: MetricId;
  airframeId?: string;
  value: string;
  unit: string;
  comparisonLabel: string;
  accent?: boolean;
}

/**
 * Reusable KPI comparison card with plain-English subtitle, hover explainer,
 * and click-through navigation to the detailed formula guide.
 */
export function MetricCard({
  label,
  plainSubtitle,
  metricId,
  airframeId,
  value,
  unit,
  comparisonLabel,
  accent = false,
}: MetricCardProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between transition-colors hover:border-slate-300">
      <div>
        <div className="flex items-start justify-between gap-2 text-xs font-medium text-slate-700">
          {metricId ? (
            <InfoExplainer metricId={metricId} label={label} airframeId={airframeId} />
          ) : (
            <span>{label}</span>
          )}
        </div>
        {plainSubtitle && (
          <div className="mt-0.5 text-[11px] text-slate-500">{plainSubtitle}</div>
        )}
        <div className="mt-2.5 flex items-baseline gap-2">
          <span
            className={`font-mono text-2xl font-semibold tabular-nums ${
              accent ? 'text-blue-700' : 'text-slate-900'
            }`}
          >
            {value}
          </span>
          <span className="font-mono text-xs text-slate-500">{unit}</span>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <span className="font-mono text-xs tabular-nums text-slate-600">{comparisonLabel}</span>
        {metricId && (
          <Link
            to="/guide"
            search={{ topic: metricId, airframe: airframeId }}
            className="text-[11px] font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Explain →
          </Link>
        )}
      </div>
    </div>
  );
}
