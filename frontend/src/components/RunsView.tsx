'use client';

import Link from 'next/link';
import { useRuns } from '../hooks/useRuns';
import { formatPaise, formatTime } from '../lib/format';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Lists every past run with its progress and decision counts, so a run can be reopened any time.
 */
export function RunsView() {
  const { data, error, loading, reload } = useRuns();

  if (loading && data === null) {
    return <Loading label="Loading runs..." />;
  }
  if (data === null) {
    return <ErrorBox message={error ?? 'Could not load runs.'} onRetry={reload} />;
  }
  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-slate-700">No runs yet.</p>
        <Link
          href="/upload"
          className="mt-2 inline-block font-semibold text-brand-800 hover:underline"
        >
          Start your first run
        </Link>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {data.map((run) => (
        <li key={run.id}>
          <Link
            href={`/runs/${run.id}`}
            className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-brand-600 focus:ring-2 focus:ring-brand-600 focus:outline-none"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                {run.totalInvoices} {run.totalInvoices === 1 ? 'invoice' : 'invoices'} by{' '}
                {run.submitterName}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  run.complete ? 'bg-slate-100 text-slate-700' : 'bg-brand-50 text-brand-800'
                }`}
              >
                {run.complete ? 'Complete' : `In progress: ${run.decided} of ${run.totalInvoices}`}
              </span>
            </div>
            <p className="text-xs text-slate-500">{formatTime(run.createdAt)}</p>
            <p className="mt-2 text-sm text-slate-700">
              Approve {run.approved} - Hold {run.held} - Reject {run.rejected}
              {run.amountOnHoldPaise > 0 ? ` - On hold ${formatPaise(run.amountOnHoldPaise)}` : ''}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
