import type { ParasiteComponent } from '../types/aero';

interface DragShareChartProps {
  components: readonly ParasiteComponent[];
}

/**
 * Instant-read horizontal share chart highlighting which components drive parasite drag.
 */
export function DragShareChart({ components }: DragShareChartProps) {
  const sorted = [...components]
    .filter((c) => c.pct_total > 0.05)
    .sort((a, b) => b.pct_total - a.pct_total)
    .slice(0, 8);

  if (sorted.length === 0) return null;
  const maxPct = Math.max(...sorted.map((c) => c.pct_total), 1);

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/60 p-4">
      <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
        <span>Drag contribution by component</span>
        <span className="font-mono">Share of total f</span>
      </div>
      <div className="space-y-2">
        {sorted.map((c, idx) => (
          <div key={`${c.name}-${idx}`} className="grid grid-cols-[minmax(0,140px)_1fr_54px] items-center gap-3 text-xs sm:grid-cols-[minmax(0,200px)_1fr_58px]">
            <span className="truncate font-mono text-[11px] text-slate-700" title={c.name}>
              {c.name}
            </span>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.max(2, (c.pct_total / maxPct) * 100)}%` }}
              />
            </div>
            <span className="text-right font-mono text-[11px] tabular-nums text-slate-700">
              {c.pct_total.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
