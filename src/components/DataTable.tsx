import type { ReactNode } from 'react';
import type { MetricId } from '../data/metricGlossary';
import { InfoExplainer } from './InfoExplainer';

export interface TableColumn<T> {
  key: string;
  header: ReactNode;
  metricId?: MetricId;
  airframeId?: string;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
  footer?: ReactNode;
}

interface DataTableProps<T> {
  columns: readonly TableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  showFooter?: boolean;
  emptyMessage?: string;
}

/**
 * Generic tabular-numeral data table supporting interactive metric explainers on column headers.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  showFooter = false,
  emptyMessage = 'No records available.',
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-500 py-4">{emptyMessage}</p>;
  }

  return (
    <div className="max-w-full overflow-x-auto" role="region" aria-label="Scrollable data table" tabIndex={0}>
      <table className="w-full min-w-max border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-2.5 px-3 first:pl-0 last:pr-0 font-medium ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {col.metricId ? (
                  <InfoExplainer
                    metricId={col.metricId}
                    label={typeof col.header === 'string' ? col.header : undefined}
                    airframeId={col.airframeId}
                    align={col.align === 'right' ? 'right' : 'left'}
                  />
                ) : (
                  col.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
          {rows.map((row, idx) => (
            <tr key={rowKey(row, idx)} className="hover:bg-slate-50">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`py-2 px-3 first:pl-0 last:pr-0 ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
          {showFooter && (
            <tr className="border-t border-slate-300 bg-slate-50 font-semibold font-mono tabular-nums">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`py-2.5 px-3 first:pl-0 last:pr-0 text-slate-900 ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {col.footer ?? null}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
