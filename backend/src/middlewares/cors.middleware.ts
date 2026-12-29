import type { NextFunction, Request, Response } from 'express';

/**
 * Builds a middleware that allows browser calls only from the given frontend origin.
 */
export function createCors(allowedOrigin: string) {
  /**
   * Adds CORS headers for the allowed origin and answers preflight requests.
   */
  return function cors(req: Request, res: Response, next: NextFunction): void {
    const origin = req.headers.origin;
    if (origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}
