import { Router } from 'express';
import {
  getSettingsController,
  updateSettingsController,
} from '../controllers/settings.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the settings read and update routes.
 */
export function createSettingsRouter(context: AppContext): Router {
  const router = Router();
  router.get('/', (req, res) => getSettingsController(context, req, res));
  router.put('/', (req, res) => updateSettingsController(context, req, res));
  return router;
}
