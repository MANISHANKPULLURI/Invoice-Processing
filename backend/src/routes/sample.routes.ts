import { join } from 'node:path';
import { Router } from 'express';
import { downloadSampleController, listSamplesController } from '../controllers/sample.controller';

/**
 * Builds the routes that list and serve the bundled sample PDFs.
 */
export function createSampleRouter(directory = join(process.cwd(), 'samples')): Router {
  const router = Router();
  router.get('/', (req, res) => listSamplesController(directory, req, res));
  router.get('/:fileName', (req, res) => downloadSampleController(directory, req, res));
  return router;
}
