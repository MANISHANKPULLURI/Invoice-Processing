import { Router } from 'express';
import { getReviewQueueController } from '../controllers/review-queue.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the review queue route.
 */
export function createReviewQueueRouter(context: AppContext): Router {
  const router = Router();
  router.get('/', (req, res) => getReviewQueueController(context, req, res));
  return router;
}
