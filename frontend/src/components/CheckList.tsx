import { CHECK_INFO } from '../lib/labels';
import type { CheckResult } from '../lib/types';

const STATUS_STYLE: Record<CheckResult['status'], string> = {
  PASS: 'bg-emerald-50 text-emerald-800',
  FAIL: 'bg-red-50 text-red-800',
  SKIPPED: 'bg-slate-100 text-slate-600',
};

/**
 * Shows every check with its status and, for failures, the value found beside the value expected.
 */
export function CheckList({ checks }: { checks: CheckResult[] }) {
  if (checks.length === 0) {
    return <p className="text-sm text-slate-500">No checks ran for this invoice.</p>;
  }
  return (
    <ul className="space-y-2">
      {checks.map((check) => (
        <li key={check.code} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[check.status]}`}>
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
          <p className="mt-1 text-sm text-slate-800">{check.message}</p>
          {check.status === 'FAIL' ? (
            <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-md bg-red-50 p-2">
                <dt className="text-xs font-semibold text-red-800">On the invoice</dt>
                <dd className="break-words text-slate-900">{check.invoiceValue ?? 'Not stated'}</dd>
              </div>
              <div className="rounded-md bg-emerald-50 p-2">
                <dt className="text-xs font-semibold text-emerald-800">Expected</dt>
                <dd className="break-words text-slate-900">
                  {check.expectedValue ?? 'Not stated'}
                </dd>
              </div>
            </dl>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
