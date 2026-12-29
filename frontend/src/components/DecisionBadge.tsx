import { DECISION_LABEL } from '../lib/labels';
import type { Outcome } from '../lib/types';

const LOOK: Record<Outcome, { dot: string; pill: string }> = {
  APPROVE: { dot: 'bg-emerald-600', pill: 'bg-emerald-50 text-emerald-900 ring-emerald-600/25' },
  HOLD: { dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-900 ring-amber-600/25' },
  REJECT: { dot: 'bg-red-600', pill: 'bg-red-50 text-red-900 ring-red-600/25' },
  CORRECTION_REQUESTED: {
    dot: 'bg-slate-500',
    pill: 'bg-slate-100 text-slate-800 ring-slate-500/25',
  },
};

/**
 * Shows a decision as a pill with a coloured dot and its name, or Pending when none exists yet.
 */
export function DecisionBadge({ decision }: { decision: Outcome | null }) {
  const look = decision === null ? null : LOOK[decision];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
        look?.pill ?? 'bg-slate-100 text-slate-600 ring-slate-500/20'
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${look?.dot ?? 'bg-slate-400'}`}
      />
      {decision === null ? 'Pending' : DECISION_LABEL[decision]}
    </span>
  );
}
