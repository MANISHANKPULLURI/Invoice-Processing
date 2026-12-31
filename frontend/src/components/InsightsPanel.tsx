'use client';

import { useEffect, useState } from 'react';
import { useDashboard } from '../hooks/useDashboard';
import { readDashboardParams, writeDashboardParams } from '../lib/dashboard-params';
import { formatTime, totalsLines } from '../lib/format';
import { CHECK_INFO } from '../lib/labels';
import type { BatchSummary } from '../lib/types';
import { Dropdown } from './Dropdown';
import { FindingBarChart, FindingPieChart } from './FindingCharts';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Shows filters and charts of findings by rule, the full rule list and the vendors with the most problems.
 */
export function InsightsPanel({
  batchId,
  runs,
  onSelect,
}: {
  batchId: string | null;
  runs: BatchSummary[];
  onSelect: (batchId: string | null) => void;
}) {
  const [decision, setDecision] = useState(() => readDashboardParams().decision);
  const [currency, setCurrency] = useState(() => readDashboardParams().currency);
  const [selectedRuns, setSelectedRuns] = useState<string[]>(() =>
    batchId !== null
      ? [batchId]
      : readDashboardParams()
          .runs.split(',')
          .filter((id) => id !== ''),
  );
  const [runsOpen, setRunsOpen] = useState(false);
  const { data, error, loading, reload } = useDashboard(batchId, decision, currency, selectedRuns);

  useEffect(() => {
    writeDashboardParams({
      decision,
      currency,
      runs: selectedRuns.length === 1 && selectedRuns[0] === batchId ? '' : selectedRuns.join(','),
    });
  }, [decision, currency, selectedRuns, batchId]);

  if (loading && data === null) {
    return <Loading label="Loading findings..." />;
  }
  if (data === null) {
    return (
      <div className="p-4">
        <ErrorBox message={error ?? 'Could not load the findings.'} onRetry={reload} />
      </div>
    );
  }
  const filtered = decision !== '' || currency !== '' || selectedRuns.length > 0;
  if (data.findings.length === 0 && !filtered) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <p className="text-sm font-medium text-slate-800">No findings</p>
        <p className="mt-1 text-sm text-slate-500">Nothing is on hold or rejected.</p>
      </div>
    );
  }
  const currencies =
    data.currencies && data.currencies.length > 0
      ? data.currencies
      : [
          ...new Set(
            data.findings.flatMap((finding) => finding.amounts.map((item) => item.currency)),
          ),
        ];

  /**
   * Clears the insight filters and the run choice back to every held and rejected invoice.
   */
  function clearFilters(): void {
    setDecision('');
    setCurrency('');
    setSelectedRuns([]);
    onSelect(null);
  }

  /**
   * Applies a new set of chosen runs and keeps the dashboard selection in step when it is one run.
   */
  function applyRuns(next: string[]): void {
    setSelectedRuns(next);
    onSelect(next.length === 1 ? (next[0] ?? null) : null);
  }

  /**
   * Adds or removes one run from the chosen runs.
   */
  function toggleRun(id: string): void {
    applyRuns(
      selectedRuns.includes(id)
        ? selectedRuns.filter((item) => item !== id)
        : [...selectedRuns, id],
    );
  }

  const selectedRun =
    selectedRuns.length === 1 ? runs.find((run) => run.id === selectedRuns[0]) : null;
  const runsLabel =
    selectedRuns.length === 0
      ? 'All runs'
      : selectedRuns.length === 1
        ? (selectedRun?.name ?? `Run from ${selectedRun?.submitterName ?? 'one run'}`)
        : `${selectedRuns.length} runs`;

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="relative">
          <span className="block text-xs font-medium text-slate-600">Runs</span>
          <button
            type="button"
            aria-label="Choose runs"
            aria-expanded={runsOpen}
            onClick={() => setRunsOpen((open) => !open)}
            className="mt-1 flex min-w-[12rem] max-w-[22rem] items-center justify-between gap-3 rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-sm text-slate-900 focus:border-accent-500 focus:ring-1 focus:ring-accent-500 focus:outline-none"
          >
            <span className="truncate">{runsLabel}</span>
            <span aria-hidden="true" className="text-xs text-slate-500">
              {runsOpen ? 'Close' : 'Change'}
            </span>
          </button>
          {runsOpen ? (
            <div
              role="group"
              aria-label="Runs to show"
              className="dropdown-panel absolute z-30 mt-1 max-h-72 w-[24rem] max-w-[85vw] overflow-y-auto rounded-xl border border-slate-200 bg-surface p-1 shadow-lg"
            >
              <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-900 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={selectedRuns.length === 0}
                  onChange={() => applyRuns([])}
                  className="h-4 w-4 accent-accent-500"
                />
                All runs
              </label>
              {runs.length === 0 ? (
                <p className="px-2 py-2 text-xs text-slate-500">No past runs yet.</p>
              ) : null}
              {runs.map((run) => (
                <label
                  key={run.id}
                  className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-sm text-slate-900 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedRuns.includes(run.id)}
                    onChange={() => toggleRun(run.id)}
                    className="mt-0.5 h-4 w-4 accent-accent-500"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {run.name ?? `Run from ${run.submitterName}`}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {run.submitterName} - {run.submitterEmail} - {formatTime(run.createdAt)} -{' '}
                      {run.totalInvoices} {run.totalInvoices === 1 ? 'invoice' : 'invoices'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          ) : null}
        </div>
        <Dropdown
          id="insight-outcome"
          label="Outcome"
          value={decision}
          onChange={setDecision}
          options={[
            { value: '', label: 'All outcomes' },
            { value: 'HOLD', label: 'Held' },
            { value: 'REJECT', label: 'Rejected' },
          ]}
        />
        <Dropdown
          id="insight-currency"
          label="Currency"
          value={currency}
          onChange={setCurrency}
          options={[
            { value: '', label: 'All currencies' },
            ...currencies.map((code) => ({ value: code, label: code })),
          ]}
        />
        {filtered ? (
          <button type="button" onClick={clearFilters} className="btn btn-secondary btn-sm">
            Clear filters
          </button>
        ) : null}
      </div>

      {data.findings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-surface px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-800">No findings match these filters</p>
          <p className="mt-1 text-sm text-slate-500">
            Try another run, outcome or currency, or clear the filters.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section
              aria-label="Share of findings by rule"
              className="rounded-xl border border-slate-200 bg-surface p-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">Share of findings by rule</h2>
              <p className="mt-1 text-xs text-slate-500">
                Share of invoice findings. One invoice with two problems counts under both rules.
              </p>
              <div className="mt-4">
                <FindingPieChart findings={data.findings} />
              </div>
            </section>
            <section
              aria-label="Invoices per rule chart"
              className="rounded-xl border border-slate-200 bg-surface p-4"
            >
              <h2 className="text-sm font-semibold text-slate-900">Invoices per rule</h2>
              <p className="mt-1 text-xs text-slate-500">
                Number of held or rejected invoices failing each rule.
              </p>
              <div className="mt-4">
                <FindingBarChart findings={data.findings} />
              </div>
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section aria-label="Findings by rule">
              <h2 className="text-sm font-semibold text-slate-900">Findings by rule</h2>
              <p className="mt-1 text-xs text-slate-500">
                Held and rejected invoices only. An invoice with two problems is counted under both.
              </p>
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
                {data.findings.map((finding) => (
                  <li
                    key={finding.code}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {CHECK_INFO[finding.code]?.finding ?? finding.code}
                        <span className="ml-2 font-mono text-xs font-normal text-slate-400">
                          {finding.code}
                        </span>
                      </p>
                    </div>
                    <div className="tabular text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {finding.invoices} {finding.invoices === 1 ? 'invoice' : 'invoices'}
                      </p>
                      {totalsLines(finding.amounts).map((line) => (
                        <p key={line} className="text-xs text-slate-500">
                          {line}
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="Vendors at risk">
              <h2 className="text-sm font-semibold text-slate-900">
                Vendors with the most problems
              </h2>
              <p className="mt-1 text-xs text-slate-500">Held and rejected invoices by vendor.</p>
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-surface">
                {data.vendorsAtRisk.map((vendor) => (
                  <li
                    key={vendor.vendor}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <p className="min-w-0 truncate text-sm font-medium text-slate-900">
                      {vendor.vendor}
                    </p>
                    <div className="tabular shrink-0 text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {vendor.invoices} {vendor.invoices === 1 ? 'invoice' : 'invoices'}
                      </p>
                      {totalsLines(vendor.amounts).map((line) => (
                        <p key={line} className="text-xs text-slate-500">
                          {line}
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
