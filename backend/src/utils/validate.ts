import type { Request } from 'express';
import type { z } from 'zod';
import { HttpError } from './http-error';

/**
 * Formats a Zod error into a short message listing the invalid fields.
 */
export function formatZodError(error: z.ZodError): string {
  const details = error.issues.map((issue) => {
    const path = issue.path.join('.');
    return path === '' ? issue.message : `${path}: ${issue.message}`;
  });
  return details.join('; ');
}

/**
 * Validates external input with a Zod schema and throws a 400 error on failure.
 */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, formatZodError(parsed.error));
  }
  return parsed.data;
}

/**
 * Reads one route parameter as a single string.
 */
export function routeParam(req: Request, name: string): string {
  const value: unknown = req.params[name];
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    const first: unknown = value[0];
    return typeof first === 'string' ? first : '';
  }
  return '';
}
