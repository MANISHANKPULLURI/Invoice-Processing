import { join } from 'node:path';
import { Router } from 'express';
import { downloadSampleController, listSamplesController } from '../controllers/sample.controller';

/**
 * Builds the routes that list and serve the bundled sample PDFs and the 50 invoice batch.
 */
export function createSampleRouter(directory = join(process.cwd(), 'samples')): Router {
  const batchDirectory = join(directory, 'batch-50');
  const router = Router();
  router.get('/batch-50', (req, res) => listSamplesController(batchDirectory, req, res));
  router.get('/batch-50/:fileName', (req, res) =>
    downloadSampleController(batchDirectory, req, res),
  );
  router.get('/', (req, res) => listSamplesController(directory, req, res));
  router.get('/:fileName', (req, res) => downloadSampleController(directory, req, res));
  return router;
}
