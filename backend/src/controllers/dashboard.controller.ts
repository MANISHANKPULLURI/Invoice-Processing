import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { SEED_HISTORY_BATCH_ID } from '../repositories/seed';
import type { Outcome } from '../schemas/decision.schema';
import { dashboardQuerySchema } from '../schemas/request.schema';
import {
  summariseFindings,
  summariseVendorsAtRisk,
  type FindingSummary,
  type VendorRisk,
} from '../services/insights.service';
import { DEFAULT_CURRENCY } from '../utils/currency';
import { MoneyTally, type MoneyTotal } from '../utils/money-totals';
import { parseInput } from '../utils/validate';

export interface DashboardSummary {
  totalInvoices: number;
  pending: number;
  byDecision: Record<Outcome, number>;
  amountsOnHold: MoneyTotal[];
  fraudHolds: number;
  batches: number;
  findings: FindingSummary[];
  vendorsAtRisk: VendorRisk[];
  currencies: string[];
}

/**
 * Builds dashboard counts, amount on hold and fraud hold count from uploaded invoices, for every run or for one run when a batch id is given.
 */
export async function getDashboardController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const { batchId, batchIds, decision, currency } = parseInput(dashboardQuerySchema, req.query);
  const chosenIds = (batchIds ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  const [allInvoices, allBatches] = await Promise.all([
    context.repos.invoices.list(),
    context.repos.batches.list(),
  ]);
  const selectedBatch = (id: string): boolean =>
    batchId !== undefined ? id === batchId : chosenIds.length === 0 || chosenIds.includes(id);
  const invoices = allInvoices.filter(
    (invoice) => invoice.batchId !== SEED_HISTORY_BATCH_ID && selectedBatch(invoice.batchId),
  );
  const batches = allBatches.filter(
    (batch) => batch.id !== SEED_HISTORY_BATCH_ID && selectedBatch(batch.id),
  );
  const byDecision: Record<Outcome, number> = {
    APPROVE: 0,
    HOLD: 0,
    REJECT: 0,
    CORRECTION_REQUESTED: 0,
  };
  let pending = 0;
  const onHold = new MoneyTally();
  let fraudHolds = 0;
  for (const invoice of invoices) {
    if (invoice.decision !== null) {
      byDecision[invoice.decision] += 1;
    }
    if (invoice.status !== 'DECIDED') {
      pending += 1;
    }
    if (invoice.decision === 'HOLD') {
      onHold.add(invoice.fields?.currency ?? null, invoice.fields?.total ?? 0);
      if (invoice.checks.some((check) => check.status === 'FAIL' && check.severity === 'FRAUD')) {
        fraudHolds += 1;
      }
    }
  }
  const currencyOf = (invoice: (typeof invoices)[number]): string =>
    invoice.fields?.currency ?? DEFAULT_CURRENCY;
  const filtered = invoices.filter(
    (invoice) =>
      (decision === undefined || invoice.decision === decision) &&
      (currency === undefined || currencyOf(invoice) === currency.toUpperCase()),
  );
  const currencies = [...new Set(invoices.map(currencyOf))].sort((a, b) => {
    if (a === DEFAULT_CURRENCY) {
      return -1;
    }
    if (b === DEFAULT_CURRENCY) {
      return 1;
    }
    return a.localeCompare(b);
  });
  const summary: DashboardSummary = {
    totalInvoices: invoices.length,
    pending,
    byDecision,
    amountsOnHold: onHold.totals(),
    fraudHolds,
    batches: batches.length,
    findings: summariseFindings(filtered),
    vendorsAtRisk: summariseVendorsAtRisk(filtered),
    currencies,
  };
  res.json(summary);
}
