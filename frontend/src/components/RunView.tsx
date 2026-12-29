'use client';

import Link from 'next/link';
import { useBatch } from '../hooks/useBatch';
import { reportUrl } from '../lib/api';
import { formatPaise } from '../lib/format';
import type { Invoice } from '../lib/types';
import { DecisionBadge } from './DecisionBadge';
import { StageTrack } from './StageTrack';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Shows one invoice row with its stages and a link to its result.
 */
function RunRow({ invoice }: { invoice: Invoice }) {
  const done = invoice.status === 'DECIDED';
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{invoice.fileName}</p>
          <p className="text-xs text-slate-500">
            {invoice.fields?.invoiceNumber ?? 'Invoice number not read yet'}
            {invoice.fields?.total != null ? ` - ${formatPaise(invoice.fields.total)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <DecisionBadge decision={invoice.decision} />
          {done ? (
            <Link
              href={`/invoices/${invoice.id}`}
              className="text-sm font-semibold text-teal-800 hover:underline"
            >
              View result
            </Link>
          ) : null}
        </div>
      </div>
      <div className="mt-3">
        <StageTrack invoice={invoice} />
      </div>
      {done && invoice.reason ? (
        <p className="mt-3 text-sm text-slate-700">{invoice.reason}</p>
      ) : null}
    </li>
  );
}

/**
 * Shows live counts, a progress bar and per invoice stages for a batch.
 */
export function RunView({ batchId }: { batchId: string }) {
  const { data, error, loading, reload } = useBatch(batchId);

  if (loading && data === null) {
    return <Loading label="Loading run..." />;
  }
  if (data === null) {
    return <ErrorBox message={error ?? 'Run not found.'} onRetry={reload} />;
  }
  const { progress } = data;
  const counts = {
    APPROVE: data.invoices.filter((invoice) => invoice.decision === 'APPROVE').length,
    HOLD: data.invoices.filter((invoice) => invoice.decision === 'HOLD').length,
    REJECT: data.invoices.filter((invoice) => invoice.decision === 'REJECT').length,
  };
  const finished = progress.decided === progress.total;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {finished ? 'Run complete' : 'Run in progress'}
        </h1>
        <p className="text-sm text-slate-600">
          {progress.total} {progress.total === 1 ? 'invoice' : 'invoices'} submitted by{' '}
          {data.submitterName}
        </p>
      </header>

      {error ? <ErrorBox message={error} /> : null}

      <section aria-label="Progress" className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex justify-between text-sm font-medium text-slate-700">
          <span>
            {progress.decided} of {progress.total} decided
          </span>
          <span>{progress.percentComplete}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={progress.percentComplete}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className="h-full bg-teal-600 transition-all"
            style={{ width: `${progress.percentComplete}%` }}
          />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
          <Count label="Queued" value={progress.queued} />
          <Count label="Processing" value={progress.processing} />
          <Count label="Approve" value={counts.APPROVE} />
          <Count label="Hold" value={counts.HOLD} />
          <Count label="Reject" value={counts.REJECT} />
        </dl>
      </section>

      <ul className="space-y-3">
        {data.invoices.map((invoice) => (
          <RunRow key={invoice.id} invoice={invoice} />
        ))}
      </ul>

      {finished ? (
        <div className="flex flex-wrap gap-3">
          <a
            href={reportUrl(batchId)}
            className="rounded-md border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus:ring-2 focus:ring-teal-600 focus:outline-none"
          >
            Download PDF report
          </a>
          <Link
            href="/upload"
            className="inline-block rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Start another run
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Shows one labelled count.
 */
function Count({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-xl font-semibold text-slate-900">{value}</dd>
    </div>
  );
}
