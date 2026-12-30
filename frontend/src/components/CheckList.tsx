import { CHECK_INFO } from '../lib/labels';
import type { CheckResult } from '../lib/types';
import { HelpLink } from './HelpLink';

const STATUS_ORDER: Record<CheckResult['status'], number> = { FAIL: 0, SKIPPED: 1, PASS: 2 };

const STATUS_LOOK: Record<CheckResult['status'], string> = {
  FAIL: 'bg-red-50 text-red-800 ring-red-600/25',
  SKIPPED: 'bg-slate-100 text-slate-700 ring-slate-500/25',
  PASS: 'bg-emerald-50 text-emerald-900 ring-emerald-600/25',
};

/**
 * Shows one check as a row: its status, name and result, with the two values side by side when it failed.
 */
function CheckRow({ check }: { check: CheckResult }) {
  const failed = check.status === 'FAIL';
  const needsAttention = check.status !== 'PASS';
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={`w-[4.5rem] shrink-0 rounded-sm px-2 py-0.5 text-center text-xs font-semibold ring-1 ring-inset ${STATUS_LOOK[check.status]}`}
        >
          {check.status}
        </span>
        <span className="text-sm font-semibold text-slate-900">
          {CHECK_INFO[check.code]?.title ?? check.code}
        </span>
        <span className="font-mono text-xs text-slate-400">{check.code}</span>
        {check.severity === 'FRAUD' ? (
          <span className="rounded-sm bg-red-700 px-2 py-0.5 text-xs font-semibold text-white">
            FRAUD RISK
          </span>
        ) : null}
      </div>
      <div className="mt-1 pl-[5.25rem]">
        {CHECK_INFO[check.code] ? (
          <p className="text-xs text-slate-500">{CHECK_INFO[check.code]?.explain}</p>
        ) : null}
        <p className="mt-1 text-sm text-slate-700">{check.message}</p>
        {needsAttention ? (
          <p className="mt-1">
            <HelpLink topic={`check-${check.code}`}>What does this check mean?</HelpLink>
          </p>
        ) : null}
        {failed ? (
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-red-200 bg-surface p-3">
              <dt className="text-xs font-semibold text-red-800">On the invoice</dt>
              <dd className="mt-0.5 break-words text-slate-900">
                {check.invoiceValue ?? 'Not stated'}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-surface p-3">
              <dt className="text-xs font-semibold text-slate-600">Expected</dt>
              <dd className="mt-0.5 break-words text-slate-900">
                {check.expectedValue ?? 'Not stated'}
              </dd>
            </div>
          </dl>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Lists every check in one table, failures first, with a count of failed, skipped and passed checks above it.
 */
export function CheckList({ checks }: { checks: CheckResult[] }) {
  if (checks.length === 0) {
    return <p className="p-4 text-sm text-slate-500">No checks ran for this invoice.</p>;
  }
  const count = (status: CheckResult['status']): number =>
    checks.filter((check) => check.status === status).length;
  const sorted = [...checks].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">
        {count('FAIL') === 0 ? 'Every check passed. ' : ''}
        {count('FAIL')} failed, {count('SKIPPED')} skipped, {count('PASS')} passed, {checks.length}{' '}
        in total.
      </p>
      <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-surface">
        {sorted.map((check) => (
          <CheckRow key={check.code} check={check} />
        ))}
      </ul>
    </div>
  );
}
