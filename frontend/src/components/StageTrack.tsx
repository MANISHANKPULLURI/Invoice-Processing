import { STAGES } from '../lib/labels';
import type { Invoice, StageStatus } from '../lib/types';

/**
 * Works out the latest status of one stage from an invoice's stage events.
 */
function stageStatus(invoice: Invoice, stage: string): StageStatus {
  const events = invoice.stages.filter((event) => event.stage === stage);
  const last = events[events.length - 1];
  return last ? last.status : 'PENDING';
}

const STYLE: Record<StageStatus, string> = {
  PENDING: 'bg-slate-100 text-slate-500',
  RUNNING: 'bg-teal-100 text-teal-800 animate-pulse',
  PASSED: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-red-100 text-red-800',
  SKIPPED: 'bg-slate-100 text-slate-500',
};

const TEXT: Record<StageStatus, string> = {
  PENDING: 'Waiting',
  RUNNING: 'Running',
  PASSED: 'Done',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
};

/**
 * Shows the five processing stages of an invoice with their current status.
 */
export function StageTrack({ invoice }: { invoice: Invoice }) {
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Processing stages">
      {STAGES.map(({ stage, label }) => {
        const status = stageStatus(invoice, stage);
        return (
          <li key={stage} className={`rounded-md px-2 py-1 text-xs font-medium ${STYLE[status]}`}>
            {label}: {TEXT[status]}
          </li>
        );
      })}
    </ol>
  );
}
