'use client';

import Link from 'next/link';
import { useBatch } from '../hooks/useBatch';
import { reportUrl } from '../lib/api';
import { formatPaise } from '../lib/format';
import type { Invoice } from '../lib/types';
import { DecisionBadge } from './DecisionBadge';
import { Icon } from './Icon';
import { JourneyBar } from './JourneyBar';
import { PageNav } from './PageNav';
import { StageTrack } from './StageTrack';
import { ErrorBox, Loading } from './StatusMessage';

const COUNT_STYLES = {
  slate: 'border-slate-300 text-slate-900',
  brand: 'border-brand-500 text-brand-800',
  emerald: 'border-emerald-500 text-emerald-800',
  amber: 'border-amber-500 text-amber-800',
  red: 'border-red-500 text-red-800',
};

/**
 * Picks the invoice to open next: one that needs a person first, otherwise the first decided one.
 */
function firstToOpen(invoices: Invoice[]): Invoice | null {
  const decided = invoices.filter((invoice) => invoice.status === 'DECIDED');
  return (
    decided.find((invoice) => invoice.decision === 'HOLD') ??
    decided.find((invoice) => invoice.decision === 'REJECT') ??
    decided[0] ??
    null
  );
}

/**
 * Shows one invoice row with its stages and a link to its result.
 */
function RunRow({ invoice }: { invoice: Invoice }) {
  const done = invoice.status === 'DECIDED';
  return (
    <li className="lift rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
            <Icon name="file" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{invoice.fileName}</p>
            <p className="text-xs text-slate-500">
              {invoice.fields?.invoiceNumber ?? 'Invoice number not read yet'}
              {invoice.fields?.total != null ? ` - ${formatPaise(invoice.fields.total)}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <DecisionBadge decision={invoice.decision} />
          {done ? (
            <Link
              href={`/invoices/${invoice.id}`}
              className="text-sm font-semibold text-brand-800 hover:underline"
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
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{invoice.reason}</p>
      ) : null}
    </li>
  );
}

/**
 * Shows one labelled count as a card.
 */
function Count({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: keyof typeof COUNT_STYLES;
}) {
  return (
    <div
      className={`rounded-lg border-t-4 bg-white p-3 text-center shadow-sm ${COUNT_STYLES[tone]}`}
    >
      <dd className="text-2xl font-semibold">{value}</dd>
      <dt className="text-xs text-slate-600">{label}</dt>
    </div>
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
  const count = (decision: Invoice['decision']): number =>
    data.invoices.filter((invoice) => invoice.decision === decision).length;
  const finished = progress.decided === progress.total;
  const target = firstToOpen(data.invoices);

  return (
    <div className="space-y-6">
      <JourneyBar
        current={2}
        links={['/', '/upload', `/runs/${batchId}`, target ? `/invoices/${target.id}` : null]}
      />
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {finished ? 'Run complete' : 'Run in progress'}
        </h1>
        <p className="text-sm text-slate-600">
          {progress.total} {progress.total === 1 ? 'invoice' : 'invoices'} submitted by{' '}
          {data.submitterName}.{' '}
          {finished
            ? 'Open an invoice to see why it was approved, held or rejected.'
            : 'You can leave this page. The run keeps going and stays under Runs.'}
        </p>
      </header>

      {error ? <ErrorBox message={error} /> : null}

      <section aria-label="Progress" className="rounded-xl border border-slate-200 bg-white p-5">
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
          className="mt-2 h-3 overflow-hidden rounded-full bg-slate-200"
        >
          <div
            className={`h-full rounded-full bg-brand-600 transition-all duration-500 ${
              finished ? '' : 'progress-live'
            }`}
            style={{ width: `${progress.percentComplete}%` }}
          />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Count label="Queued" value={progress.queued} tone="slate" />
          <Count label="Processing" value={progress.processing} tone="brand" />
          <Count label="Approve" value={count('APPROVE')} tone="emerald" />
          <Count label="Hold" value={count('HOLD')} tone="amber" />
          <Count label="Reject" value={count('REJECT')} tone="red" />
        </dl>
        {finished ? (
          <a
            href={reportUrl(batchId)}
            className="mt-4 inline-block rounded-md border border-brand-700 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50 focus:ring-2 focus:ring-brand-600 focus:outline-none"
          >
            Download PDF report
          </a>
        ) : null}
      </section>

      <ul className="space-y-3">
        {data.invoices.map((invoice) => (
          <RunRow key={invoice.id} invoice={invoice} />
        ))}
      </ul>

      <PageNav
        prev={{ href: '/upload', label: 'Add more invoices', hint: 'Upload' }}
        next={
          target
            ? {
                href: `/invoices/${target.id}`,
                label: 'See the results',
                hint:
                  target.decision === 'APPROVE' ? target.fileName : `Start with ${target.fileName}`,
              }
            : null
        }
      />
    </div>
  );
}
