import { Router } from 'express';
import { getDashboardController } from '../controllers/dashboard.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the dashboard summary route.
 */
export function createDashboardRouter(context: AppContext): Router {
  const router = Router();
  router.get('/', (req, res) => getDashboardController(context, req, res));
  return router;
}
