import { Router } from 'express';
import {
  downloadBatchReportController,
  getBatchController,
  listBatchesController,
  uploadBatchController,
} from '../controllers/batch.controller';
import type { AppContext } from '../interfaces/app-context';
import { uploadPdfFiles } from '../middlewares/upload.middleware';

/**
 * Builds the batch upload and status routes.
 */
export function createBatchRouter(context: AppContext): Router {
  const router = Router();
  router.get('/', (req, res) => listBatchesController(context, req, res));
  router.post('/', uploadPdfFiles, (req, res) => uploadBatchController(context, req, res));
  router.get('/:id', (req, res) => getBatchController(context, req, res));
  router.get('/:id/report', (req, res) => downloadBatchReportController(context, req, res));
  return router;
}
