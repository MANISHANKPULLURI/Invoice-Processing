import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { resetDemoData } from '../services/batch.service';

/**
 * Clears queued jobs and run data, then reloads the demo seed.
 */
export async function resetDemoController(
  context: AppContext,
  _req: Request,
  res: Response,
): Promise<void> {
  await resetDemoData(context);
  res.json({ reset: true });
}
