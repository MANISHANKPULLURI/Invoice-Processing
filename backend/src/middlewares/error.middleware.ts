import type { NextFunction, Request, Response } from 'express';

/**
 * Converts unexpected errors into a JSON response.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const message = error instanceof Error ? error.message : 'Internal server error';
  console.error(error);
  res.status(500).json({ error: message });
}
