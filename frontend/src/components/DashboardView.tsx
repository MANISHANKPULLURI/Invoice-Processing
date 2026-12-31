'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useReviewQueue } from '../hooks/useReviewQueue';
import { useRuns } from '../hooks/useRuns';
import { readDashboardParams, writeDashboardParams } from '../lib/dashboard-params';
import { formatTime } from '../lib/format';
import { InsightsPanel } from './InsightsPanel';
import { InvoiceFeed } from './InvoiceFeed';
import { ReviewQueueList, scopedQueue } from './ReviewQueueList';
import { RunsView } from './RunsView';
import { Loading } from './StatusMessage';
import { SummaryStrip } from './SummaryStrip';
import { Tabs } from './Tabs';

/**
 * Subscribes to nothing, because being in the browser never changes after the first render.
 */
function subscribeNothing(): () => void {
  return () => undefined;
}

/**
 * Shows the dashboard once the browser can read the saved view from the address.
 */
export function DashboardView() {
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  return inBrowser ? <DashboardContent /> : <Loading label="Loading dashboard..." />;
}

/**
 * Shows the dashboard: totals across all invoices above a panel with the runs and every invoice.
 */
function DashboardContent() {
  const [tab, setTab] = useState(() => readDashboardParams().tab);
  const [chosen, setChosen] = useState(() => {
    const saved = readDashboardParams();
    return (saved.runs || saved.run).split(',').filter((id) => id !== '');
  });
  const { data } = useRuns();
  const selectedIds = data ? chosen.filter((id) => data.some((run) => run.id === id)) : chosen;
  const selected =
    selectedIds.length === 1 ? (data?.find((run) => run.id === selectedIds[0]) ?? null) : null;
  const runs = chosen.join(',');

  useEffect(() => {
    writeDashboardParams({ tab, runs, run: '' });
  }, [tab, runs]);

  useEffect(() => {
    if (runs === '' || tab !== 'runs') {
      return;
    }
    /**
     * Clears the chosen runs when a click on the runs list lands on plain space rather than on a control.
     */
    function clearOnPlainClick(event: MouseEvent): void {
      const target = event.target;
      if (target instanceof Element && !target.closest('button, a, input, label, [role=tab]')) {
        setChosen([]);
      }
    }
    document.addEventListener('click', clearOnPlainClick);
    return () => document.removeEventListener('click', clearOnPlainClick);
  }, [runs, tab]);

  /**
   * Chooses one run from the runs list, or every run again.
   */
  function selectRun(id: string | null): void {
    setChosen(id === null ? [] : [id]);
  }

  const allQueued = useReviewQueue().data;
  const queue = allQueued ? scopedQueue(allQueued, selectedIds) : null;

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
      {selectedIds.length > 0 ? (
        <p className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-slate-700">
          {selected
            ? `Showing figures for ${selected.name ?? `the run from ${selected.submitterName}`}, ${formatTime(selected.createdAt)}.`
            : `Showing figures for ${selectedIds.length} chosen runs.`}
          <button type="button" onClick={() => setChosen([])} className="btn btn-secondary btn-sm">
            Show all runs
          </button>
        </p>
      ) : null}
      <SummaryStrip batchIds={selectedIds} />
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
          {tab === 'runs' ? <RunsView selectedIds={selectedIds} onSelect={selectRun} /> : null}
          {tab === 'invoices' ? <InvoiceFeed batchIds={selectedIds} /> : null}
          {tab === 'insights' ? (
            <InsightsPanel selectedRuns={selectedIds} runs={data ?? []} onSelectRuns={setChosen} />
          ) : null}
          {tab === 'queue' ? <ReviewQueueList batchIds={selectedIds} /> : null}
        </div>
      </section>
    </>
  );
}
