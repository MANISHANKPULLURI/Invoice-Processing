'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useDebounced } from '../hooks/useDebounced';
import { useEndOfList } from '../hooks/useEndOfList';
import { useInvoiceFeed } from '../hooks/useInvoiceFeed';
import { formatMoney, formatTime } from '../lib/format';
import type { Invoice } from '../lib/types';
import { DecisionBadge } from './DecisionBadge';
import { Icon } from './Icon';
import { ErrorBox } from './StatusMessage';

const DECISIONS = [
  { value: '', label: 'All' },
  { value: 'APPROVE', label: 'Approve' },
  { value: 'HOLD', label: 'Hold' },
  { value: 'REJECT', label: 'Reject' },
  { value: 'CORRECTION_REQUESTED', label: 'Correction' },
  { value: 'PENDING', label: 'Pending' },
];

/**
 * Shows one invoice as a row that opens its result.
 */
function FeedRow({ invoice }: { invoice: Invoice }) {
  return (
    <li className="border-b border-slate-100 last:border-b-0">
      <Link
        href={`/invoices/${invoice.id}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3 hover:bg-accent-50 focus:bg-accent-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset sm:grid-cols-[minmax(0,1fr)_8rem_7.5rem_9rem]"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {invoice.fields?.invoiceNumber ?? invoice.fileName}
          </p>
          <p className="truncate text-xs text-slate-500">
            {invoice.fields?.vendorName ?? 'Vendor not read'} - {invoice.fileName}
          </p>
        </div>
        <p className="tabular hidden text-right text-sm text-slate-700 sm:block">
          {invoice.fields?.total != null
            ? formatMoney(invoice.fields.total, invoice.fields.currency)
            : '-'}
        </p>
        <div className="flex justify-end">
          <DecisionBadge decision={invoice.decision} />
        </div>
        <p className="hidden text-right text-xs text-slate-500 sm:block">
          {formatTime(invoice.createdAt)}
        </p>
      </Link>
    </li>
  );
}

/**
 * Lists every uploaded invoice with a search box and decision filters, loading more as you scroll.
 */
export function InvoiceFeed({ batchId }: { batchId: string | null }) {
  const [text, setText] = useState('');
  const [decision, setDecision] = useState('');
  const search = useDebounced(text.trim());
  const feed = useInvoiceFeed({ search, decision, batchId });
  const marker = useEndOfList(feed.loadMore, feed.hasMore);
  const filtered = search !== '' || decision !== '';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">Search invoices</span>
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400">
            <Icon name="search" className="h-4 w-4" />
          </span>
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search invoice number, vendor, PO or file"
            className="w-full rounded-lg border border-slate-300 bg-surface py-2 pr-3 pl-9 text-sm focus:border-accent-500 focus:ring-2 focus:ring-accent-500/30 focus:outline-none"
          />
        </label>
        <div role="group" aria-label="Filter by decision" className="flex flex-wrap gap-1.5">
          {DECISIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={decision === option.value}
              onClick={() => setDecision(option.value)}
              className={`btn btn-sm ${decision === option.value ? 'btn-primary' : 'btn-secondary'}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {feed.error ? (
          <div className="p-4">
            <ErrorBox message={feed.error} />
          </div>
        ) : null}
        {feed.loading ? (
          <p role="status" className="p-8 text-center text-sm text-slate-500">
            Loading invoices...
          </p>
        ) : null}
        {!feed.loading && !feed.error && feed.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Icon name="file" className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              {filtered ? 'No invoices match' : 'No invoices yet'}
            </p>
            {filtered ? (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setDecision('');
                }}
                className="btn btn-secondary btn-sm mt-3"
              >
                Clear search and filters
              </button>
            ) : (
              <Link href="/upload" className="btn btn-primary btn-sm mt-3">
                Upload invoices
              </Link>
            )}
          </div>
        ) : null}
        {feed.items.length > 0 ? (
          <ul>
            <li className="hidden grid-cols-[minmax(0,1fr)_8rem_7.5rem_9rem] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-500 sm:grid">
              <span>Invoice and vendor</span>
              <span className="text-right">Total</span>
              <span className="text-right">Decision</span>
              <span className="text-right">Uploaded</span>
            </li>
            {feed.items.map((invoice) => (
              <FeedRow key={invoice.id} invoice={invoice} />
            ))}
            {feed.hasMore ? (
              <li ref={marker} className="px-4 py-3 text-center">
                <button
                  type="button"
                  onClick={feed.loadMore}
                  disabled={feed.loadingMore}
                  className="btn btn-quiet btn-sm"
                >
                  {feed.loadingMore ? 'Loading more...' : 'Load more'}
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      <p className="shrink-0 border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
        {feed.loading ? ' ' : `Showing ${feed.items.length} of ${feed.total} invoices`}
      </p>
    </div>
  );
}
