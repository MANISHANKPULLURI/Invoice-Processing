import type { Request, Response } from 'express';
import type { AppContext } from '../interfaces/app-context';
import { settingsSchema } from '../schemas/procurement.schema';
import { parseInput } from '../utils/validate';

/**
 * Returns the current tolerance and approval limit settings.
 */
export async function getSettingsController(
  context: AppContext,
  _req: Request,
  res: Response,
): Promise<void> {
  res.json(await context.repos.settings.get());
}

/**
 * Validates and stores new tolerance and approval limit settings.
 */
export async function updateSettingsController(
  context: AppContext,
  req: Request,
  res: Response,
): Promise<void> {
  const settings = parseInput(settingsSchema, req.body as unknown);
  res.json(await context.repos.settings.update(settings));
}
