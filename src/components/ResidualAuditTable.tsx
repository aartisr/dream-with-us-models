import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ResidualSummary } from '../utils/solverResiduals';
import { formatMetric } from '../utils/aeroMath';

interface ResidualAuditTableProps {
  summary: ResidualSummary;
  solverLabel: string;
}

/**
 * Displays per-component residual differences between browser geometry estimates
 * and authoritative OpenVSP solver outputs.
 */
export function ResidualAuditTable({ summary, solverLabel }: ResidualAuditTableProps) {
  const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  const fmtCounts = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} cts`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-medium text-slate-800">
          {summary.flaggedCount === 0 ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
          )}
          <span>
            Estimator vs. {solverLabel}
          </span>
        </div>
        <div className="font-mono text-[11px] tabular-nums text-slate-600">
          Swet {fmtPct(summary.totalSwetDeltaPct)} · f {fmtPct(summary.totalFDeltaPct)} · CD0 {fmtCounts(summary.totalCd0DeltaCounts)}
        </div>
      </div>

      <div className="max-w-full overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-medium">Component</th>
              <th className="px-3 py-2 text-right font-medium">Solver Swet</th>
              <th className="px-3 py-2 text-right font-medium">Est. Swet</th>
              <th className="px-3 py-2 text-right font-medium">Δ Swet</th>
              <th className="px-3 py-2 text-right font-medium">Solver f</th>
              <th className="px-3 py-2 text-right font-medium">Est. f</th>
              <th className="py-2 pl-3 text-right font-medium">Δ CD0</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {summary.rows.map((r, idx) => (
              <tr key={`${r.name}-${idx}`} className={r.flagged ? 'bg-amber-50/40' : 'hover:bg-slate-50'}>
                <td className="py-2 pr-3 font-sans font-medium text-slate-800">{r.name}</td>
                <td className="px-3 py-2 text-right text-slate-600">{formatMetric(r.solverSwet, 1)}</td>
                <td className="px-3 py-2 text-right text-slate-900">{formatMetric(r.estSwet, 1)}</td>
                <td className={`px-3 py-2 text-right ${Math.abs(r.swetDeltaPct) > 15 ? 'text-amber-700 font-medium' : 'text-slate-600'}`}>
                  {fmtPct(r.swetDeltaPct)}
                </td>
                <td className="px-3 py-2 text-right text-slate-600">{r.solverF.toFixed(3)}</td>
                <td className="px-3 py-2 text-right text-slate-900">{r.estF.toFixed(3)}</td>
                <td className={`py-2 pl-3 text-right ${Math.abs(r.cd0DeltaCounts) > 10 ? 'text-amber-700 font-medium' : 'text-slate-600'}`}>
                  {fmtCounts(r.cd0DeltaCounts)}
                </td>
              </tr>
            ))}
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold text-slate-900">
              <td className="py-2.5 pr-3 font-sans">Totals</td>
              <td className="px-3 py-2.5 text-right">{formatMetric(summary.solverTotalSwet, 1)}</td>
              <td className="px-3 py-2.5 text-right">{formatMetric(summary.estTotalSwet, 1)}</td>
              <td className="px-3 py-2.5 text-right">{fmtPct(summary.totalSwetDeltaPct)}</td>
              <td className="px-3 py-2.5 text-right">{summary.solverTotalF.toFixed(3)}</td>
              <td className="px-3 py-2.5 text-right">{summary.estTotalF.toFixed(3)}</td>
              <td className="py-2.5 pl-3 text-right">{fmtCounts(summary.totalCd0DeltaCounts)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
