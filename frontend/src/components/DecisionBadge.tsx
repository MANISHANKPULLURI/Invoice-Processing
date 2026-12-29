import { DECISION_LABEL, DECISION_STYLE } from '../lib/labels';
import type { Outcome } from '../lib/types';

/**
 * Shows a decision as coloured text, or Pending when none exists yet.
 */
export function DecisionBadge({ decision }: { decision: Outcome | null }) {
  if (decision === null) {
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-500/20 ring-inset">
        Pending
      </span>
    );
  }
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${DECISION_STYLE[decision]}`}
    >
      {DECISION_LABEL[decision]}
    </span>
  );
}
