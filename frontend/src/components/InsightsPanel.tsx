'use client';

import { useState } from 'react';
import { useDashboard } from '../hooks/useDashboard';
import { totalsLines } from '../lib/format';
import { CHECK_INFO } from '../lib/labels';
import { FindingBarChart, FindingPieChart } from './FindingCharts';
import { ErrorBox, Loading } from './StatusMessage';

/**
 * Shows filters and charts of findings by rule, the full rule list and the vendors with the most problems.
 */
export function InsightsPanel({ batchId }: { batchId: string | null }) {
  const [decision, setDecision] = useState('');
  const [currency, setCurrency] = useState('');
  const { data, error, loading, reload } = useDashboard(batchId, decision, currency);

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
  const filtered = decision !== '' || currency !== '';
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
   * Clears both insight filters back to every held and rejected invoice.
   */
  function clearFilters(): void {
    setDecision('');
    setCurrency('');
  }

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="insight-outcome" className="block text-xs font-medium text-slate-600">
            Outcome
          </label>
          <select
            id="insight-outcome"
            value={decision}
            onChange={(event) => setDecision(event.target.value)}
            className="mt-1 rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-sm text-slate-900 focus:border-accent-500 focus:ring-1 focus:ring-accent-500 focus:outline-none"
          >
            <option value="">All outcomes</option>
            <option value="HOLD">Held</option>
            <option value="REJECT">Rejected</option>
          </select>
        </div>
        <div>
          <label htmlFor="insight-currency" className="block text-xs font-medium text-slate-600">
            Currency
          </label>
          <select
            id="insight-currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
            className="mt-1 rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-sm text-slate-900 focus:border-accent-500 focus:ring-1 focus:ring-accent-500 focus:outline-none"
          >
            <option value="">All currencies</option>
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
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
            Try another outcome or currency, or clear the filters.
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
                        {CHECK_INFO[finding.code]?.title ?? finding.code}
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
