import { STAGES } from '../lib/labels';
import type { Invoice, StageStatus } from '../lib/types';

const DOT: Record<StageStatus, string> = {
  PENDING: 'bg-slate-200',
  RUNNING: 'bg-accent-500 animate-pulse',
  PASSED: 'bg-slate-800',
  FAILED: 'bg-red-600',
  SKIPPED: 'bg-slate-300',
};

const WORD: Record<StageStatus, string> = {
  PENDING: 'waiting',
  RUNNING: 'running',
  PASSED: 'done',
  FAILED: 'failed',
  SKIPPED: 'skipped',
};

/**
 * Works out the latest status of one stage from an invoice's stage events.
 */
function statusOf(invoice: Invoice, stage: string): StageStatus {
  const events = invoice.stages.filter((event) => event.stage === stage);
  return events[events.length - 1]?.status ?? 'PENDING';
}

/**
 * Shows the five stages as small dots in a row, with each stage named for screen readers and tooltips.
 */
export function StageDots({ invoice }: { invoice: Invoice }) {
  const summary = STAGES.map(
    ({ stage, label }) => `${label} ${WORD[statusOf(invoice, stage)]}`,
  ).join(', ');
  return (
    <span
      role="img"
      aria-label={`Stages: ${summary}`}
      title={summary}
      className="flex items-center gap-1"
    >
      {STAGES.map(({ stage }) => (
        <span key={stage} className={`h-2 w-2 rounded-full ${DOT[statusOf(invoice, stage)]}`} />
      ))}
    </span>
  );
}
