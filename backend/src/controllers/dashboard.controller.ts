import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { SEED_HISTORY_BATCH_ID } from '../repositories/seed';
import type { Outcome } from '../schemas/decision.schema';

export interface DashboardSummary {
  totalInvoices: number;
  pending: number;
  byDecision: Record<Outcome, number>;
  amountOnHoldPaise: number;
  fraudHolds: number;
  batches: number;
}

/**
 * Builds dashboard counts, amount on hold and fraud hold count from uploaded invoices, leaving out the seeded history.
 */
export async function getDashboardController(
  context: AppContext,
  _req: Request,
  res: Response,
): Promise<void> {
  const [allInvoices, allBatches] = await Promise.all([
    context.repos.invoices.list(),
    context.repos.batches.list(),
  ]);
  const invoices = allInvoices.filter((invoice) => invoice.batchId !== SEED_HISTORY_BATCH_ID);
  const batches = allBatches.filter((batch) => batch.id !== SEED_HISTORY_BATCH_ID);
  const byDecision: Record<Outcome, number> = {
    APPROVE: 0,
    HOLD: 0,
    REJECT: 0,
    CORRECTION_REQUESTED: 0,
  };
  let pending = 0;
  let amountOnHoldPaise = 0;
  let fraudHolds = 0;
  for (const invoice of invoices) {
    if (invoice.decision !== null) {
      byDecision[invoice.decision] += 1;
    }
    if (invoice.status !== 'DECIDED') {
      pending += 1;
    }
    if (invoice.decision === 'HOLD') {
      amountOnHoldPaise += invoice.fields?.total ?? 0;
      if (invoice.checks.some((check) => check.status === 'FAIL' && check.severity === 'FRAUD')) {
        fraudHolds += 1;
      }
    }
  }
  const summary: DashboardSummary = {
    totalInvoices: invoices.length,
    pending,
    byDecision,
    amountOnHoldPaise,
    fraudHolds,
    batches: batches.length,
  };
  res.json(summary);
}
