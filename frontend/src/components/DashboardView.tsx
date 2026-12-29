'use client';

import { useState } from 'react';
import { useRuns } from '../hooks/useRuns';
import { InvoiceFeed } from './InvoiceFeed';
import { RunsView } from './RunsView';
import { SummaryStrip } from './SummaryStrip';
import { Tabs } from './Tabs';

/**
 * Shows the dashboard: totals across all invoices above a panel with the runs and every invoice.
 */
export function DashboardView() {
  const [tab, setTab] = useState('runs');
  const { data } = useRuns();

  return (
    <>
      <div className="shrink-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-600">
          Everything you have uploaded. Open a run, or search every invoice.
        </p>
      </div>
      <SummaryStrip />
      <section className="flex min-h-[22rem] min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-surface lg:min-h-0">
        <Tabs
          label="Dashboard views"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'runs', label: 'Runs', badge: data ? String(data.length) : undefined },
            { id: 'invoices', label: 'All invoices' },
          ]}
        />
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="flex min-h-0 flex-1 flex-col"
        >
          {tab === 'runs' ? <RunsView /> : <InvoiceFeed />}
        </div>
      </section>
    </>
  );
}
