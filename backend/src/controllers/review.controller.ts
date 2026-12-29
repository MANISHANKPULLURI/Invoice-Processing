import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { reviewRequestSchema } from '../schemas/request.schema';
import { validateReviewBasics } from '../services/review.service';
import { HttpError } from '../utils/http-error';
import { parseInput, routeParam } from '../utils/validate';

/**
 * Queues a manual review action on the decide queue after checking it is allowed.
 */
export async function reviewInvoiceController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const invoiceId = routeParam(req, 'id');
  const review = parseInput(reviewRequestSchema, req.body as unknown);
  const invoice = await context.repos.invoices.getById(invoiceId);
  if (invoice === null) {
    throw new HttpError(404, 'Invoice not found.');
  }
  validateReviewBasics(invoice, review);
  const jobId = await context.queues.enqueueReview({
    kind: 'REVIEW',
    invoiceId,
    action: review.action,
    reviewerName: review.reviewerName,
    note: review.note,
    verifiedByPhone: review.verifiedByPhone,
  });
  res.status(202).json({ accepted: true, invoiceId, jobId });
}
