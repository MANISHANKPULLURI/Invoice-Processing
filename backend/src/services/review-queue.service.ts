import type { Invoice } from '../schemas/workflow.schema';

export interface ReviewQueueItem {
  id: string;
  batchId: string;
  fileName: string;
  invoiceNumber: string | null;
  vendorName: string | null;
  total: number | null;
  currency: string | null;
  createdAt: string;
  reason: string | null;
  nextAction: string | null;
  fraud: boolean;
  failedCodes: string[];
}

/**
 * Checks whether an invoice has a failed check with fraud severity.
 */
function isFraud(invoice: Invoice): boolean {
  return invoice.checks.some((check) => check.status === 'FAIL' && check.severity === 'FRAUD');
}

/**
 * Builds the review queue: invoices on hold, fraud first and then the oldest.
 */
export function buildReviewQueue(invoices: Invoice[]): ReviewQueueItem[] {
  return invoices
    .filter((invoice) => invoice.status === 'DECIDED' && invoice.decision === 'HOLD')
    .map((invoice) => ({
      id: invoice.id,
      batchId: invoice.batchId,
      fileName: invoice.fileName,
      invoiceNumber: invoice.fields?.invoiceNumber ?? null,
      vendorName: invoice.fields?.vendorName ?? null,
      total: invoice.fields?.total ?? null,
      currency: invoice.fields?.currency ?? null,
      createdAt: invoice.createdAt,
      reason: invoice.reason,
      nextAction: invoice.nextAction,
      fraud: isFraud(invoice),
      failedCodes: invoice.checks.filter((check) => check.status === 'FAIL').map((c) => c.code),
      sequence: invoice.sequence,
    }))
    .sort((a, b) => {
      if (a.fraud !== b.fraud) {
        return a.fraud ? -1 : 1;
      }
      return a.createdAt.localeCompare(b.createdAt) || a.sequence - b.sequence;
    })
    .map(({ sequence: _sequence, ...item }) => item);
}
