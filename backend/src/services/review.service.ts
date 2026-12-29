import type { AppContext } from '../interfaces/app-context';
import { runDecision } from '../rules/index';
import type { ReviewJobData } from '../schemas/job.schema';
import type { ReviewRequest } from '../schemas/request.schema';
import type { Invoice } from '../schemas/workflow.schema';
import { HttpError } from '../utils/http-error';
import { appendAudit } from './invoice-log';
import { readPdf } from './pdf';

/**
 * Checks that a review action is allowed for the current invoice state.
 */
export function validateReviewBasics(
  invoice: Invoice,
  review: Pick<ReviewRequest, 'action' | 'verifiedByPhone'>,
): void {
  if (invoice.status !== 'DECIDED') {
    throw new HttpError(409, 'This invoice is still being processed.');
  }
  if (invoice.decision === 'APPROVE') {
    throw new HttpError(409, 'This invoice is already approved.');
  }
  if (review.action === 'REJECT' && invoice.decision === 'REJECT') {
    throw new HttpError(409, 'This invoice is already rejected.');
  }
  if (review.action === 'REQUEST_CORRECTION' && invoice.decision === 'CORRECTION_REQUESTED') {
    throw new HttpError(409, 'A correction has already been requested for this invoice.');
  }
  if (review.action !== 'APPROVE') {
    return;
  }
  if (invoice.decision === 'REJECT') {
    throw new HttpError(409, 'A rejected invoice cannot be approved.');
  }
  if (invoice.decision === 'CORRECTION_REQUESTED') {
    throw new HttpError(409, 'A correction has been requested for this invoice.');
  }
  if (invoice.fields === null) {
    throw new HttpError(
      409,
      'This invoice has no extracted fields. Re-run extraction or request a correction.',
    );
  }
  const fraudFinding = invoice.checks.find(
    (check) =>
      check.code === 'BANK_MISMATCH' && check.status === 'FAIL' && check.severity === 'FRAUD',
  );
  if (fraudFinding && !review.verifiedByPhone) {
    throw new HttpError(
      400,
      'Bank details differ from the vendor record. Confirm that you verified the bank details by phone before approving.',
    );
  }
}

/**
 * Loads the PDF text layer needed to rerun checks during a manual approval.
 */
async function reviewTextLayer(context: AppContext, invoice: Invoice): Promise<string | null> {
  if (invoice.hasTextLayer !== true) {
    return null;
  }
  const pdf = await context.repos.pdfs.get(invoice.id);
  if (pdf === null) {
    throw new HttpError(409, 'The original PDF is missing, so checks cannot be rerun.');
  }
  const reading = await readPdf(pdf);
  return reading.hasTextLayer ? reading.text : null;
}

/**
 * Applies a review action on the decide queue and records the reviewer's decision.
 */
export async function applyReview(context: AppContext, data: ReviewJobData): Promise<Invoice> {
  const invoice = await context.repos.invoices.getById(data.invoiceId);
  if (invoice === null) {
    throw new HttpError(404, 'Invoice not found.');
  }
  validateReviewBasics(invoice, data);
  const at = new Date().toISOString();
  let updated = invoice;

  if (data.action === 'APPROVE') {
    if (invoice.fields === null) {
      throw new HttpError(409, 'This invoice has no extracted fields to approve.');
    }
    const fields = invoice.fields;
    const [textLayer, vendors, purchaseOrders, invoices, settings] = await Promise.all([
      reviewTextLayer(context, invoice),
      context.repos.vendors.list(),
      context.repos.purchaseOrders.list(),
      context.repos.invoices.list(),
      context.repos.settings.get(),
    ]);
    const result = runDecision({
      invoiceId: invoice.id,
      fields,
      hasTextLayer: invoice.hasTextLayer === true,
      textLayer,
      vendors,
      purchaseOrders,
      invoices,
      settings,
    });
    const rejectFinding = result.checks.find(
      (check) => check.status === 'FAIL' && check.severity === 'REJECT',
    );
    if (rejectFinding) {
      throw new HttpError(409, rejectFinding.message);
    }
    const fraudFinding = result.checks.find(
      (check) => check.status === 'FAIL' && check.severity === 'FRAUD',
    );
    if (fraudFinding && !data.verifiedByPhone) {
      throw new HttpError(
        400,
        'Bank details differ from the vendor record. Confirm that you verified the bank details by phone before approving.',
      );
    }
    const override = result.decision !== 'APPROVE';
    const failedCodes = result.checks
      .filter((check) => check.status === 'FAIL')
      .map((check) => check.code);
    updated = {
      ...updated,
      decision: 'APPROVE',
      reason: override
        ? `Approved by ${data.reviewerName} overriding ${failedCodes.join(', ')}. Note: ${data.note}`
        : `Approved by ${data.reviewerName} after manual review. Note: ${data.note}`,
      nextAction: 'Ready for payment.',
      checks: result.checks,
      reviews: [
        ...updated.reviews,
        {
          action: data.action,
          reviewerName: data.reviewerName,
          note: data.note,
          verifiedByPhone: data.verifiedByPhone,
          override,
          at,
        },
      ],
    };
    updated = appendAudit(
      updated,
      data.reviewerName,
      'REVIEW_APPROVE',
      override ? `Override hold (${failedCodes.join(', ')}). ${data.note}` : data.note,
      at,
    );
  } else if (data.action === 'REJECT') {
    updated = {
      ...updated,
      decision: 'REJECT',
      reason: `Rejected by ${data.reviewerName}. Note: ${data.note}`,
      nextAction: 'Do not pay this invoice. Reply to the vendor with the reason.',
      reviews: [
        ...updated.reviews,
        {
          action: data.action,
          reviewerName: data.reviewerName,
          note: data.note,
          verifiedByPhone: data.verifiedByPhone,
          override: false,
          at,
        },
      ],
    };
    updated = appendAudit(updated, data.reviewerName, 'REVIEW_REJECT', data.note, at);
  } else {
    updated = {
      ...updated,
      decision: 'CORRECTION_REQUESTED',
      reason: `Correction requested by ${data.reviewerName}. Note: ${data.note}`,
      nextAction: 'Ask the vendor for a corrected invoice and upload it when it arrives.',
      reviews: [
        ...updated.reviews,
        {
          action: data.action,
          reviewerName: data.reviewerName,
          note: data.note,
          verifiedByPhone: data.verifiedByPhone,
          override: false,
          at,
        },
      ],
    };
    updated = appendAudit(updated, data.reviewerName, 'REVIEW_REQUEST_CORRECTION', data.note, at);
  }

  await context.repos.invoices.update(updated);
  return updated;
}
