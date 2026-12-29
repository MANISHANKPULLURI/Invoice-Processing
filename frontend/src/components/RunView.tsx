'use client';

import Link from 'next/link';
import { useBatch } from '../hooks/useBatch';
import { useIncremental } from '../hooks/useIncremental';
import { reportUrl } from '../lib/api';
import { formatPaise } from '../lib/format';
import type { Invoice } from '../lib/types';
import { DecisionBadge } from './DecisionBadge';
import { HelpLink } from './HelpLink';
import { Icon } from './Icon';
import { JourneyBar } from './JourneyBar';
import { PageNav } from './PageNav';
import { StageDots } from './StageDots';
import { ErrorBox, Loading } from './StatusMessage';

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
 * Shows one invoice as a row: stages, file, total, decision and a link to its result.
 */
function RunRow({ invoice }: { invoice: Invoice }) {
  const done = invoice.status === 'DECIDED';
  const body = (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_7rem_7.5rem]">
      <StageDots invoice={invoice} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-slate-900">{invoice.fileName}</p>
        <p className="truncate text-xs text-slate-500" title={invoice.reason ?? undefined}>
          {done && invoice.reason
            ? invoice.reason
            : (invoice.fields?.invoiceNumber ?? 'Reading the invoice...')}
        </p>
      </div>
      <p className="tabular hidden text-right text-sm text-slate-700 sm:block">
        {invoice.fields?.total != null ? formatPaise(invoice.fields.total) : '-'}
      </p>
      <div className="flex justify-end">
        <DecisionBadge decision={invoice.decision} />
      </div>
    </div>
  );
  return (
    <li className="border-b border-slate-100 last:border-b-0">
      {done ? (
        <Link
          href={`/invoices/${invoice.id}`}
          aria-label={`View result for ${invoice.fileName}`}
          className="block hover:bg-accent-50 focus:bg-accent-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset"
        >
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  );
}

/**
 * Lists the invoices of a run a page at a time, loading more as the list is scrolled.
 */
function RunRows({ invoices }: { invoices: Invoice[] }) {
  const { visible, sentinel, hasMore } = useIncremental(invoices.length);
  return (
    <ul>
      {invoices.slice(0, visible).map((invoice) => (
        <RunRow key={invoice.id} invoice={invoice} />
      ))}
      {hasMore ? (
        <li ref={sentinel as never} className="px-4 py-3 text-center text-xs text-slate-400">
          Loading more...
        </li>
      ) : null}
    </ul>
  );
}

/**
 * Shows one line of the legend with a coloured dot, a label and a count.
 */
function Legend({ dot, label, value }: { dot: string; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <dt className="flex items-center gap-2 text-slate-600">
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${dot}`} />
        {label}
      </dt>
      <dd className="tabular font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

/**
 * Shows live progress and counts on the left and the invoices in a scrolling list on the right.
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
    <>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {finished ? 'Run complete' : 'Run in progress'}
          </h1>
          <p className="text-sm text-slate-600">
            {progress.total} {progress.total === 1 ? 'invoice' : 'invoices'} from{' '}
            {data.submitterName}.{finished ? '' : ' You can leave this page. The run keeps going.'}
          </p>
        </div>
        <JourneyBar
          current={2}
          links={['/', '/upload', `/runs/${batchId}`, target ? `/invoices/${target.id}` : null]}
        />
      </div>

      {error ? <ErrorBox message={error} /> : null}

      <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section
          aria-label="Progress"
          className="flex flex-col rounded-xl border border-slate-200 bg-surface p-5 lg:self-start"
        >
          <p className="tabular text-4xl font-semibold tracking-tight text-slate-900">
            {progress.decided}
            <span className="text-xl font-medium text-slate-400"> / {progress.total}</span>
          </p>
          <p className="text-sm text-slate-600">invoices decided</p>
          <div
            role="progressbar"
            aria-valuenow={progress.percentComplete}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Run progress"
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className={`h-full rounded-full bg-accent-500 transition-all duration-500 ${
                finished ? '' : 'progress-live'
              }`}
              style={{ width: `${progress.percentComplete}%` }}
            />
          </div>
          <dl className="mt-4 divide-y divide-slate-100">
            <Legend dot="bg-slate-300" label="Queued" value={progress.queued} />
            <Legend dot="bg-accent-500" label="Processing" value={progress.processing} />
            <Legend dot="bg-emerald-600" label="Approve" value={count('APPROVE')} />
            <Legend dot="bg-amber-500" label="Hold" value={count('HOLD')} />
            <Legend dot="bg-red-600" label="Reject" value={count('REJECT')} />
          </dl>
          <p className="mt-3">
            <HelpLink topic="outcomes">What do these outcomes mean?</HelpLink>
          </p>
          {finished ? (
            <a
              href={reportUrl(batchId)}
              className="mt-4 flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:border-accent-500 hover:bg-accent-50 focus:ring-2 focus:ring-accent-500 focus:outline-none"
            >
              <Icon name="file" className="h-4 w-4" />
              Download PDF report
            </a>
          ) : null}
        </section>

        <section
          aria-label="Invoices in this run"
          className="flex min-h-[20rem] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0"
        >
          <div className="hidden shrink-0 grid-cols-[auto_minmax(0,1fr)_7rem_7.5rem] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 sm:grid">
            <span className="w-[3.1rem]">Stages</span>
            <span>Invoice and reason</span>
            <span className="text-right">Total</span>
            <span className="text-right">Decision</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <RunRows invoices={data.invoices} />
          </div>
        </section>
      </div>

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
    </>
  );
}
