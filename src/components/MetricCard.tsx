interface MetricCardProps {
  label: string;
  value: string;
  unit: string;
  comparisonLabel: string;
  accent?: boolean;
}

/**
 * Reusable KPI comparison card with tabular monospace numeric alignment.
 */
export function MetricCard({
  label,
  value,
  unit,
  comparisonLabel,
  accent = false,
}: MetricCardProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span
          className={`font-mono text-2xl font-semibold tabular-nums ${
            accent ? 'text-blue-700' : 'text-slate-900'
          }`}
        >
          {value}
        </span>
        <span className="font-mono text-xs text-slate-500">{unit}</span>
      </div>
      <div className="mt-2 font-mono text-xs tabular-nums text-slate-600">{comparisonLabel}</div>
    </div>
  );
}
