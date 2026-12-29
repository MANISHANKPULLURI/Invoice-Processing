import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { HttpError } from '../utils/http-error';
import { formatZodError } from '../utils/validate';

/**
 * Checks whether an error came from Redis running out of memory.
 */
function isRedisFullError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /oom|maxmemory/i.test(message);
}

/**
 * Maps multer upload errors to clear client messages.
 */
function multerMessage(error: multer.MulterError): { status: number; message: string } {
  if (error.code === 'LIMIT_FILE_SIZE') {
    return { status: 413, message: 'Each PDF must be 500 KB or smaller.' };
  }
  if (error.code === 'LIMIT_FILE_COUNT') {
    return { status: 400, message: 'Upload between 1 and 50 PDF files.' };
  }
  if (error.code === 'LIMIT_UNEXPECTED_FILE') {
    return { status: 400, message: 'Send PDFs in the "files" field, up to 50 files.' };
  }
  return { status: 400, message: `Upload rejected: ${error.message}` };
}

/**
 * Converts known and unexpected errors into JSON error responses.
 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    const mapped = multerMessage(error);
    res.status(mapped.status).json({ error: mapped.message });
    return;
  }
  if (error instanceof z.ZodError) {
    res.status(400).json({ error: formatZodError(error) });
    return;
  }
  if (isRedisFullError(error)) {
    res.status(507).json({
      error: 'Redis storage is full. Try a smaller batch or reset the demo data.',
    });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
}
