import { STAGES } from '../lib/labels';
import type { Invoice, StageStatus } from '../lib/types';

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
 * Names where the invoice is now: the failed stage, the running stage, Done, or Waiting.
 */
function currentName(invoice: Invoice): string {
  const failed = STAGES.find(({ stage }) => statusOf(invoice, stage) === 'FAILED');
  if (failed) {
    return `${failed.label} failed`;
  }
  const running = STAGES.find(({ stage }) => statusOf(invoice, stage) === 'RUNNING');
  if (running) {
    return running.label;
  }
  const finished = STAGES.every(({ stage }) => statusOf(invoice, stage) !== 'PENDING');
  return finished ? 'Done' : 'Waiting';
}

/**
 * Shows the current stage of an invoice as plain text, with every stage described for screen readers.
 */
export function StageBar({ invoice }: { invoice: Invoice }) {
  const summary = STAGES.map(
    ({ stage, label }) => `${label} ${WORD[statusOf(invoice, stage)]}`,
  ).join(', ');
  return (
    <span
      role="img"
      aria-label={`Stages: ${summary}`}
      title={summary}
      className="w-20 text-xs font-medium text-slate-600"
    >
      {currentName(invoice)}
    </span>
  );
}
