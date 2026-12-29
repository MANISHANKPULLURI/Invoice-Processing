import { join } from 'node:path';
import { Router } from 'express';
import {
  downloadSampleController,
  listSamplesController,
  runSamplesController,
} from '../controllers/sample.controller';
import type { AppContext } from '../interfaces/app-context';

/**
 * Builds the routes that list and serve the bundled samples and start a sample run.
 */
export function createSampleRouter(
  context: AppContext,
  directory = join(process.cwd(), 'samples'),
): Router {
  const batchDirectory = join(directory, 'batch-50');
  const router = Router();
  router.post('/run', (req, res) => runSamplesController(context, batchDirectory, req, res));
  router.get('/', (req, res) => listSamplesController(directory, req, res));
  router.get('/:fileName', (req, res) => downloadSampleController(directory, req, res));
  return router;
}
