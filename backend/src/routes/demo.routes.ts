import { Router } from 'express';
import { resetDemoController } from '../controllers/demo.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the demo reset route.
 */
export function createDemoRouter(context: AppContext): Router {
  const router = Router();
  router.post('/reset', (req, res) => resetDemoController(context, req, res));
  return router;
}
