'use client';

import { useState } from 'react';
import { CHECK_INFO } from '../lib/labels';
import type { CheckResult } from '../lib/types';
import { HelpLink } from './HelpLink';
import { Icon } from './Icon';

/**
 * Shows one check that needs attention, with the value found beside the value expected.
 */
function AttentionRow({ check }: { check: CheckResult }) {
  const failed = check.status === 'FAIL';
  return (
    <li
      className={`rounded-lg border bg-surface p-4 ${
        failed
          ? 'border-red-200 border-l-4 border-l-red-600'
          : 'border-slate-200 border-l-4 border-l-slate-400'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded px-2 py-0.5 text-xs font-bold ${
            failed ? 'bg-red-50 text-red-800' : 'bg-slate-100 text-slate-700'
          }`}
        >
          {check.status}
        </span>
        <span className="text-sm font-semibold text-slate-900">
          {CHECK_INFO[check.code]?.title ?? check.code}
        </span>
        <span className="font-mono text-xs text-slate-400">{check.code}</span>
        {check.severity === 'FRAUD' ? (
          <span className="rounded bg-red-700 px-2 py-0.5 text-xs font-bold text-white">
            FRAUD RISK
          </span>
        ) : null}
      </div>
      {CHECK_INFO[check.code] ? (
        <p className="mt-1 text-xs text-slate-500">{CHECK_INFO[check.code]?.explain}</p>
      ) : null}
      <p className="mt-2 text-sm text-slate-800">{check.message}</p>
      <p className="mt-1">
        <HelpLink topic={`check-${check.code}`}>What does this check mean?</HelpLink>
      </p>
      {failed ? (
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-md bg-red-50 p-2.5">
            <dt className="text-xs font-semibold text-red-800">On the invoice</dt>
            <dd className="break-words text-slate-900">{check.invoiceValue ?? 'Not stated'}</dd>
          </div>
          <div className="rounded-md bg-slate-50 p-2.5 ring-1 ring-slate-200 ring-inset">
            <dt className="text-xs font-semibold text-slate-700">Expected</dt>
            <dd className="break-words text-slate-900">{check.expectedValue ?? 'Not stated'}</dd>
          </div>
        </dl>
      ) : null}
    </li>
  );
}

/**
 * Shows failed and skipped checks in full, and folds the passed ones into a short list.
 */
export function CheckList({ checks }: { checks: CheckResult[] }) {
  const [showPassed, setShowPassed] = useState(false);
  if (checks.length === 0) {
    return <p className="p-4 text-sm text-slate-500">No checks ran for this invoice.</p>;
  }
  const attention = checks.filter((check) => check.status !== 'PASS');
  const passed = checks.filter((check) => check.status === 'PASS');
  return (
    <div className="space-y-4">
      {attention.length > 0 ? (
        <ul className="space-y-3">
          {attention.map((check) => (
            <AttentionRow key={check.code} check={check} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Every check passed.</p>
      )}
      {passed.length > 0 ? (
        <div>
          <button
            type="button"
            aria-expanded={showPassed}
            onClick={() => setShowPassed(!showPassed)}
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 focus:ring-2 focus:ring-accent-500 focus:outline-none"
          >
            <span className={`transition-transform ${showPassed ? 'rotate-90' : ''}`}>
              <Icon name="arrow-right" className="h-4 w-4" />
            </span>
            {showPassed ? 'Hide' : 'Show'} {passed.length} passed checks
          </button>
          {showPassed ? (
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-surface">
              {passed.map((check) => (
                <li key={check.code} className="flex items-start gap-3 px-3 py-2">
                  <span className="mt-0.5 text-emerald-700">
                    <Icon name="check" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {CHECK_INFO[check.code]?.title ?? check.code}
                    </p>
                    <p className="text-xs text-slate-500">{check.message}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
