import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { buildReviewQueue } from '../services/review-queue.service';

/**
 * Returns the invoices waiting for a person, with fraud holds first and then the oldest.
 */
export async function getReviewQueueController(
  context: AppContext,
  _req: Request,
  res: Response,
): Promise<void> {
  const items = buildReviewQueue(await context.repos.invoices.list());
  res.json({ items, total: items.length, fraud: items.filter((item) => item.fraud).length });
}
