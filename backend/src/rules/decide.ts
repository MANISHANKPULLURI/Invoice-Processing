import type { CheckResult, FindingSeverity } from '../schemas/decision.schema';
import type { Check, CheckContext } from './check';

export type AutomaticOutcome = 'APPROVE' | 'HOLD' | 'REJECT';

export interface DecisionResult {
  decision: AutomaticOutcome;
  reason: string;
  nextAction: string;
  checks: CheckResult[];
  fraud: boolean;
}

const nonBlockingSkippedCodes = new Set(['TEXT_MISMATCH']);

const severityPriority: Record<FindingSeverity, number> = {
  REJECT: 0,
  FRAUD: 1,
  HOLD: 2,
};

/**
 * Ranks finding severity for picking the primary next action.
 */
function severityRank(severity: FindingSeverity | null): number {
  return severity === null ? 99 : severityPriority[severity];
}

/**
 * Runs every check and combines the results into the strictest decision.
 */
export function combineDecision(context: CheckContext, checks: Check[]): DecisionResult {
  const results = checks.map((check) => check.run(context));
  const failures = results.filter((result) => result.status === 'FAIL');
  const blockingSkips = results.filter(
    (result) => result.status === 'SKIPPED' && !nonBlockingSkippedCodes.has(result.code),
  );
  const fraud = failures.some((failure) => failure.severity === 'FRAUD');

  if (failures.some((failure) => failure.severity === 'REJECT')) {
    const primary = [...failures].sort(
      (a, b) => severityRank(a.severity) - severityRank(b.severity),
    )[0];
    return {
      decision: 'REJECT',
      reason: buildFailureReason(failures),
      nextAction: primary?.nextAction ?? 'Do not pay this invoice.',
      checks: results,
      fraud,
    };
  }
  if (failures.length > 0) {
    const primary = [...failures].sort(
      (a, b) => severityRank(a.severity) - severityRank(b.severity),
    )[0];
    return {
      decision: 'HOLD',
      reason: buildFailureReason(failures),
      nextAction: primary?.nextAction ?? 'Review this invoice manually.',
      checks: results,
      fraud,
    };
  }
  if (blockingSkips.length > 0) {
    const reason =
      blockingSkips.length === 1 && blockingSkips[0]
        ? blockingSkips[0].message
        : `${blockingSkips.length} checks could not run: ${blockingSkips.map((skip) => skip.message).join(' ')}`;
    return {
      decision: 'HOLD',
      reason,
      nextAction: 'Review this invoice manually.',
      checks: results,
      fraud: false,
    };
  }
  return {
    decision: 'APPROVE',
    reason: `All ${results.length} checks passed.`,
    nextAction: 'Ready for payment.',
    checks: results,
    fraud: false,
  };
}

/**
 * Builds a one-line reason from one or more failed checks.
 */
function buildFailureReason(failures: CheckResult[]): string {
  if (failures.length === 1 && failures[0]) {
    return failures[0].message;
  }
  return `${failures.length} checks failed: ${failures.map((failure) => failure.message).join(' ')}`;
}
