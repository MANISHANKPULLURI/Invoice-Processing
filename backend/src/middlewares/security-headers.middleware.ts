import type { NextFunction, Request, Response } from 'express';

/**
 * Stops browsers guessing content types and sniffing referrers, and keeps API answers out of shared caches.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
}
