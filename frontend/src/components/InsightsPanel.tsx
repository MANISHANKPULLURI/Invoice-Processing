'use client';

import { useDashboard } from '../hooks/useDashboard';
import { totalsLines } from '../lib/format';
import { CHECK_INFO } from '../lib/labels';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Shows which rules held or rejected the most invoices, the money behind them, and the vendors with the most problems.
 */
export function InsightsPanel({ batchId }: { batchId: string | null }) {
  const { data, error, loading, reload } = useDashboard(batchId);

  if (loading && data === null) {
    return <Loading label="Loading findings..." />;
  }
  if (data === null) {
    return (
      <div className="p-4">
        <ErrorBox message={error ?? 'Could not load the findings.'} onRetry={reload} />
      </div>
    );
  }
  if (data.findings.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <p className="text-sm font-medium text-slate-800">No findings</p>
        <p className="mt-1 text-sm text-slate-500">Nothing is on hold or rejected.</p>
      </div>
    );
  }
  const most = Math.max(...data.findings.map((finding) => finding.invoices));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Findings by rule">
          <h2 className="text-sm font-semibold text-slate-900">Findings by rule</h2>
          <p className="mt-1 text-xs text-slate-500">
            Held and rejected invoices only. An invoice with two problems is counted under both.
          </p>
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
            {data.findings.map((finding) => (
              <li
                key={finding.code}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {CHECK_INFO[finding.code]?.title ?? finding.code}
                    <span className="ml-2 font-mono text-xs font-normal text-slate-400">
                      {finding.code}
                    </span>
                  </p>
                  <div className="mt-1.5 h-1.5 rounded-sm bg-slate-100">
                    <div
                      className="h-full rounded-sm bg-accent-500"
                      style={{ width: `${(finding.invoices / most) * 100}%` }}
                    />
                  </div>
                </div>
                <div className="tabular text-right">
                  <p className="text-sm font-semibold text-slate-900">
                    {finding.invoices} {finding.invoices === 1 ? 'invoice' : 'invoices'}
                  </p>
                  {totalsLines(finding.amounts).map((line) => (
                    <p key={line} className="text-xs text-slate-500">
                      {line}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Vendors at risk">
          <h2 className="text-sm font-semibold text-slate-900">Vendors with the most problems</h2>
          <p className="mt-1 text-xs text-slate-500">Held and rejected invoices by vendor.</p>
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
            {data.vendorsAtRisk.map((vendor) => (
              <li key={vendor.vendor} className="flex items-center justify-between gap-4 px-4 py-3">
                <p className="min-w-0 truncate text-sm font-medium text-slate-900">
                  {vendor.vendor}
                </p>
                <div className="tabular shrink-0 text-right">
                  <p className="text-sm font-semibold text-slate-900">
                    {vendor.invoices} {vendor.invoices === 1 ? 'invoice' : 'invoices'}
                  </p>
                  {totalsLines(vendor.amounts).map((line) => (
                    <p key={line} className="text-xs text-slate-500">
                      {line}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
