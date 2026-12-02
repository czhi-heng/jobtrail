import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { AppError } from '../utils/AppError';

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Limits writes (POST/PUT/PATCH/DELETE) per signed-in user, not per IP: people behind one office
 * NAT don't share a budget, and one account can't hammer the API from many IPs. Reads are free.
 * Must run after authentication (it keys on res.locals.userId), so requireAuth calls it.
 * The counter lives in memory, which is right for the single API instance this app runs; several
 * instances would need a shared store (e.g. Redis) to keep one budget per user.
 */
export function createWriteLimiter(limitPerMinute: number): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit: limitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => READS.has(req.method),
    keyGenerator: (_req, res) => `user:${res.locals.userId}`,
    // Go through the error handler so the body has the usual shape (and the request id).
    handler: (_req, _res, next) =>
      next(AppError.tooManyRequests('Too many changes in a short time, slow down a little')),
  });
}
