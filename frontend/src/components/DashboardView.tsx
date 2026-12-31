'use client';

import { useEffect, useState } from 'react';
import { useReviewQueue } from '../hooks/useReviewQueue';
import { useRuns } from '../hooks/useRuns';
import { formatTime } from '../lib/format';
import { InsightsPanel } from './InsightsPanel';
import { InvoiceFeed } from './InvoiceFeed';
import { ReviewQueueList } from './ReviewQueueList';
import { RunsView } from './RunsView';
import { SummaryStrip } from './SummaryStrip';
import { Tabs } from './Tabs';

/**
 * Shows the dashboard: totals across all invoices above a panel with the runs and every invoice.
 */
export function DashboardView() {
  const [tab, setTab] = useState('runs');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data } = useRuns();
  const selected = data?.find((run) => run.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedId === null) {
      return;
    }
    /**
     * Clears the selected run when a click lands on plain space rather than on a control.
     */
    function clearOnPlainClick(event: MouseEvent): void {
      const target = event.target;
      if (target instanceof Element && !target.closest('button, a, input, label, [role=tab]')) {
        setSelectedId(null);
      }
    }
    document.addEventListener('click', clearOnPlainClick);
    return () => document.removeEventListener('click', clearOnPlainClick);
  }, [selectedId]);
  const queue = useReviewQueue().data;

  return (
    <>
      <div className="flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="page-title text-2xl font-semibold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Figures for everything you have uploaded. Select a run to see its figures, or open it
            with View results.
          </p>
        </div>
      </div>
      {selected ? (
        <p className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-slate-700">
          Showing figures for {selected.name ?? `the run from ${selected.submitterName}`},{' '}
          {formatTime(selected.createdAt)}.
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="btn btn-secondary btn-sm"
          >
            Show all runs
          </button>
        </p>
      ) : null}
      <SummaryStrip batchId={selected ? selected.id : null} />
      <section className="flex min-h-[22rem] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0">
        <Tabs
          label="Dashboard views"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'runs', label: 'Runs', badge: data ? String(data.length) : undefined },
            { id: 'invoices', label: 'All invoices' },
            { id: 'insights', label: 'Findings' },
            {
              id: 'queue',
              label: 'Needs review',
              badge: queue ? String(queue.total) : undefined,
            },
          ]}
        />
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="enter flex min-h-0 flex-1 flex-col"
          key={tab}
        >
          {tab === 'runs' ? <RunsView selectedId={selectedId} onSelect={setSelectedId} /> : null}
          {tab === 'invoices' ? <InvoiceFeed batchId={selectedId} /> : null}
          {tab === 'insights' ? (
            <InsightsPanel batchId={selectedId} runs={data ?? []} onSelect={setSelectedId} />
          ) : null}
          {tab === 'queue' ? <ReviewQueueList batchId={selectedId} /> : null}
        </div>
      </section>
    </>
  );
}
