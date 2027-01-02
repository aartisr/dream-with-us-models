import { Link } from '@tanstack/react-router';
import type { MetricId } from '../data/metricGlossary';

interface MetricCardProps {
  label: string;
  value: string;
  unit: string;
  context: string;
  metricId?: MetricId;
  airframeId?: string;
  accent?: boolean;
  deltaTone?: 'neutral' | 'positive' | 'caution';
}

/**
 * Clean scientific KPI card with tabular numerals and minimal visual noise.
 */
export function MetricCard({
  label,
  value,
  unit,
  context,
  metricId,
  airframeId,
  accent = false,
  deltaTone = 'neutral',
}: MetricCardProps) {
  const contextColor =
    deltaTone === 'positive'
      ? 'text-emerald-700'
      : deltaTone === 'caution'
        ? 'text-amber-700'
        : 'text-slate-500';

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-600">{label}</span>
          {metricId && (
            <Link
              to="/guide"
              search={{ topic: metricId, airframe: airframeId }}
              className="text-[11px] font-medium text-slate-400 hover:text-blue-600 transition-colors"
            >
              Guide
            </Link>
          )}
        </div>
        <div className="mt-2.5 flex items-baseline gap-1.5">
          <span
            className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              accent ? 'text-blue-700' : 'text-slate-900'
            }`}
          >
            {value}
          </span>
          <span className="font-mono text-xs text-slate-500">{unit}</span>
        </div>
      </div>

      <div className={`mt-3 font-mono text-[11px] tabular-nums ${contextColor}`}>{context}</div>
    </div>
  );
}
