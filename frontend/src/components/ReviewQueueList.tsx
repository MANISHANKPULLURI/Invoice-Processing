'use client';

import Link from 'next/link';
import { useReviewQueue } from '../hooks/useReviewQueue';
import { formatMoney } from '../lib/format';
import type { ReviewQueue } from '../lib/types';
import { Icon } from './Icon';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Keeps only the queue items that belong to the chosen runs, or all of them when none is chosen.
 */
export function scopedQueue(queue: ReviewQueue, batchIds: string[]): ReviewQueue {
  if (batchIds.length === 0) {
    return queue;
  }
  const items = queue.items.filter((item) => batchIds.includes(item.batchId));
  return { items, total: items.length, fraud: items.filter((item) => item.fraud).length };
}

/**
 * Lists the held invoices waiting for a person, fraud risks first and then the oldest.
 */
export function ReviewQueueList({ batchIds }: { batchIds: string[] }) {
  const { data: all, error, loading, reload } = useReviewQueue();
  const data = all ? scopedQueue(all, batchIds) : all;

  if (loading && data === null) {
    return <Loading label="Loading the review queue..." />;
  }
  if (data === null) {
    return (
      <div className="p-4">
        <ErrorBox message={error ?? 'Could not load the review queue.'} onRetry={reload} />
      </div>
    );
  }
  if (data.items.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <span className="text-emerald-700">
          <Icon name="check" className="h-8 w-8" />
        </span>
        <p className="mt-3 text-sm font-medium text-slate-800">Nothing is waiting for review</p>
        <p className="mt-1 text-sm text-slate-500">Held invoices will show up here.</p>
      </div>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="shrink-0 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        {data.total} waiting. Fraud risks come first, then the oldest.
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {data.items.map((item) => (
          <li key={item.id} className="border-b border-slate-100 last:border-b-0">
            <Link
              href={`/invoices/${item.id}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-accent-50 focus:bg-accent-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-inset"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className="truncate">{item.invoiceNumber ?? item.fileName}</span>
                  {item.fraud ? (
                    <span className="badge bg-red-700 text-white">Fraud risk</span>
                  ) : (
                    <span className="badge bg-amber-50 text-amber-900 ring-1 ring-amber-600/25 ring-inset">
                      Hold
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {item.vendorName ?? 'Vendor not read'} - {item.fileName}
                </p>
                <p className="truncate text-xs text-slate-600" title={item.reason ?? undefined}>
                  {item.reason}
                </p>
              </div>
              <p className="tabular text-right text-sm font-medium text-slate-800">
                {item.total !== null ? formatMoney(item.total, item.currency) : '-'}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
