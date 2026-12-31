'use client';

import { useDashboard } from '../hooks/useDashboard';
import { totalsLines } from '../lib/format';

/**
 * Shows one count as a small tile with a coloured dot, a big number and a line of detail.
 */
function Tile({
  label,
  value,
  detail,
  dot,
  tint = 'border-slate-200 bg-surface',
}: {
  label: string;
  value: string;
  detail: string;
  dot: string;
  tint?: string;
}) {
  return (
    <div className={`rounded-xl border p-3 ${tint}`}>
      <p className="flex items-center gap-2 text-xs font-medium text-slate-600">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </p>
      <p className="tabular mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      <p className="tabular truncate text-xs text-slate-500">{detail}</p>
    </div>
  );
}

/**
 * Shows the counts across all uploaded invoices, or across the chosen runs: total, approved, on hold with its amount, rejected and fraud risk.
 */
export function SummaryStrip({ batchIds }: { batchIds: string[] }) {
  const { data } = useDashboard(null, '', '', batchIds);
  const count = (value: number | undefined): string => (data ? String(value ?? 0) : '-');
  return (
    <section aria-label="Totals" className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-5">
      <Tile
        label="Invoices"
        value={count(data?.totalInvoices)}
        detail={
          data
            ? `${data.batches} ${data.batches === 1 ? 'run' : 'runs'}, ${data.pending} pending`
            : ' '
        }
        dot="bg-slate-400"
      />
      <Tile
        label="Approved"
        value={count(data?.byDecision.APPROVE)}
        detail="Ready for payment"
        dot="bg-emerald-600"
      />
      <Tile
        label="On hold"
        value={count(data?.byDecision.HOLD)}
        detail={data ? totalsLines(data.amountsOnHold).join(' + ') : ' '}
        dot="bg-amber-500"
      />
      <Tile
        label="Rejected"
        value={count(data?.byDecision.REJECT)}
        detail="Do not pay"
        dot="bg-red-600"
      />
      <Tile
        label="Fraud risk"
        value={count(data?.fraudHolds)}
        detail="Bank details changed"
        dot="bg-red-600"
        tint={
          data && data.fraudHolds > 0 ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-surface'
        }
      />
    </section>
  );
}
