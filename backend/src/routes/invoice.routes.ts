import { Router } from 'express';
import {
  downloadPdfController,
  getInvoiceController,
  listInvoicesController,
  rerunInvoiceController,
} from '../controllers/invoice.controller';
import { reviewInvoiceController } from '../controllers/review.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the invoice list, detail, PDF download, review and re-run routes.
 */
export function createInvoiceRouter(context: AppContext): Router {
  const router = Router();
  router.get('/', (req, res) => listInvoicesController(context, req, res));
  router.get('/:id', (req, res) => getInvoiceController(context, req, res));
  router.get('/:id/pdf', (req, res) => downloadPdfController(context, req, res));
  router.post('/:id/review', (req, res) => reviewInvoiceController(context, req, res));
  router.post('/:id/rerun', (req, res) => rerunInvoiceController(context, req, res));
  return router;
}
