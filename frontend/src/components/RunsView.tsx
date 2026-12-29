'use client';

import Link from 'next/link';
import { useRuns } from '../hooks/useRuns';
import { useIncremental } from '../hooks/useIncremental';
import { formatPaise, formatTime } from '../lib/format';
import type { BatchSummary } from '../lib/types';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Draws a small stacked bar of approved, held and rejected invoices for one run.
 */
function Mix({ run }: { run: BatchSummary }) {
  const total = Math.max(run.totalInvoices, 1);
  const parts = [
    { value: run.approved, color: 'bg-emerald-600' },
    { value: run.held, color: 'bg-amber-500' },
    { value: run.rejected, color: 'bg-red-600' },
  ];
  return (
    <span aria-hidden="true" className="flex h-2 w-24 overflow-hidden rounded-full bg-slate-200">
      {parts.map((part, index) => (
        <span
          key={index}
          className={part.color}
          style={{ width: `${(part.value / total) * 100}%` }}
        />
      ))}
    </span>
  );
}

/**
 * Shows one run as a row that opens the run.
 */
function RunRow({ run }: { run: BatchSummary }) {
  return (
    <li className="border-b border-slate-100 last:border-b-0">
      <Link
        href={`/runs/${run.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-accent-50 focus:bg-accent-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_6.5rem_6rem_9rem_7rem]"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {run.totalInvoices} {run.totalInvoices === 1 ? 'invoice' : 'invoices'} from{' '}
            {run.submitterName}
          </p>
          <p className="text-xs text-slate-500">{formatTime(run.createdAt)}</p>
        </div>
        <span
          className={`hidden w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold sm:inline-block ${
            run.complete ? 'bg-slate-100 text-slate-700' : 'bg-accent-100 text-accent-700'
          }`}
        >
          {run.complete ? 'Complete' : `${run.decided} of ${run.totalInvoices}`}
        </span>
        <span className="hidden sm:block">
          <Mix run={run} />
        </span>
        <p className="tabular hidden text-right text-xs text-slate-600 sm:block">
          {run.approved} / {run.held} / {run.rejected}
        </p>
        <p className="tabular text-right text-sm text-slate-800">
          {run.amountOnHoldPaise > 0 ? formatPaise(run.amountOnHoldPaise) : '-'}
        </p>
      </Link>
    </li>
  );
}

/**
 * Lists every past run in a panel that scrolls on its own, so any run can be reopened.
 */
export function RunsView() {
  const { data, error, loading, reload } = useRuns();
  const { visible, sentinel, hasMore } = useIncremental(data?.length ?? 0);

  if (loading && data === null) {
    return <Loading label="Loading runs..." />;
  }
  if (data === null) {
    return <ErrorBox message={error ?? 'Could not load runs.'} onRetry={reload} />;
  }
  if (data.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
        <p className="text-slate-800">No runs yet.</p>
        <Link href="/upload" className="mt-2 font-semibold text-accent-700 hover:underline">
          Start your first run
        </Link>
      </div>
    );
  }
  return (
    <section
      aria-label="All runs"
      className="flex min-h-[20rem] flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0"
    >
      <div className="hidden shrink-0 grid-cols-[minmax(0,1fr)_6.5rem_6rem_9rem_7rem] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 sm:grid">
        <span>Run</span>
        <span>Status</span>
        <span>Mix</span>
        <span className="text-right">Approve / hold / reject</span>
        <span className="text-right">On hold</span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {data.slice(0, visible).map((run) => (
          <RunRow key={run.id} run={run} />
        ))}
        {hasMore ? (
          <li ref={sentinel as never} className="px-4 py-3 text-center text-xs text-slate-400">
            Loading more...
          </li>
        ) : null}
      </ul>
    </section>
  );
}
