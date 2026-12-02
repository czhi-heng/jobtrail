import type { RequestHandler } from 'express';
import { z, type ZodType } from 'zod';
import { AppError } from '../utils/AppError';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates and coerces request input. Parsed values are stored on `res.locals`
 * (`body`, `query`, `params`) so controllers only ever see trusted, typed data.
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, res, next) => {
    for (const key of ['params', 'query', 'body'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        throw AppError.badRequest('Validation failed', z.flattenError(result.error).fieldErrors);
      }
      res.locals[key] = result.data;
    }
    next();
  };

export const idParam = z.object({ id: z.coerce.number().int().positive() });
