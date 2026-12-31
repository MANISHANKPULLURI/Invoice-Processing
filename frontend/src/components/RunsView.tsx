'use client';

import Link from 'next/link';
import { useRuns } from '../hooks/useRuns';
import { useIncremental } from '../hooks/useIncremental';
import { reportUrl } from '../lib/api';
import { formatTime, totalsLines } from '../lib/format';
import type { BatchSummary } from '../lib/types';
import { Icon } from './Icon';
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
 * Shows one run as a row: pressing it selects the run for the dashboard figures, with View results and a report download beside it.
 */
function RunRow({
  run,
  selected,
  onSelect,
}: {
  run: BatchSummary;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) {
  return (
    <li
      className={`flex items-center border-b border-slate-100 last:border-b-0 ${
        selected ? 'bg-accent-50' : ''
      }`}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`Show figures for the run from ${run.submitterName}`}
        onClick={() => onSelect(selected ? null : run.id)}
        className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-accent-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_6.5rem_6rem_9rem_7rem]"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-900">
            {run.name ??
              `${run.totalInvoices} ${run.totalInvoices === 1 ? 'invoice' : 'invoices'} from ${
                run.submitterName
              }`}
          </span>
          <span className="block text-xs text-slate-500">
            {run.name
              ? `${run.totalInvoices} ${
                  run.totalInvoices === 1 ? 'invoice' : 'invoices'
                } from ${run.submitterName} - `
              : ''}
            {formatTime(run.createdAt)}
          </span>
        </span>
        <span
          className={`hidden text-xs font-semibold sm:block ${
            run.complete ? 'text-slate-700' : 'text-accent-700'
          }`}
        >
          {run.complete ? 'Complete' : `${run.decided} of ${run.totalInvoices}`}
        </span>
        <span className="hidden sm:block">
          <Mix run={run} />
        </span>
        <span className="tabular hidden text-right text-xs text-slate-600 sm:block">
          {run.approved} / {run.held} / {run.rejected}
        </span>
        <span className="tabular text-right text-sm text-slate-800">
          {totalsLines(run.amountsOnHold).map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </span>
      </button>
      <Link
        href={`/runs/${run.id}`}
        aria-label={`View results of the run from ${run.submitterName}`}
        className="btn btn-secondary btn-sm w-[6.5rem] shrink-0"
      >
        View results
      </Link>
      <a
        href={reportUrl(run.id)}
        download
        aria-label={`Download report for the run from ${run.submitterName}`}
        title="Download report"
        className="btn btn-secondary btn-icon mr-4 ml-2 shrink-0"
      >
        <Icon name="download" className="h-4 w-4" />
      </a>
    </li>
  );
}

/**
 * Lists every past run in a panel that scrolls on its own, so any run can be reopened.
 */
export function RunsView({
  selectedIds,
  onSelect,
}: {
  selectedIds: string[];
  onSelect: (id: string | null) => void;
}) {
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
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <p className="text-slate-800">No runs yet.</p>
        <Link href="/upload" className="btn btn-primary btn-sm mt-3">
          Start your first run
        </Link>
      </div>
    );
  }
  return (
    <section aria-label="All runs" className="flex min-h-0 flex-1 flex-col">
      <div className="hidden shrink-0 grid-cols-[minmax(0,1fr)_6.5rem_6rem_9rem_7rem] gap-x-4 border-b border-slate-200 bg-slate-50 py-2 pr-[14rem] pl-4 text-xs font-medium text-slate-500 sm:grid">
        <span>Run</span>
        <span>Status</span>
        <span>Mix</span>
        <span className="text-right">Approve / hold / reject</span>
        <span className="text-right">On hold</span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {data.slice(0, visible).map((run) => (
          <RunRow
            key={run.id}
            run={run}
            selected={selectedIds.includes(run.id)}
            onSelect={onSelect}
          />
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
