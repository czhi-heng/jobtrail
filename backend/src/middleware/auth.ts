import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { createWriteLimiter } from './rate-limit';

export interface AccessTokenPayload {
  sub: string; // user id
  email: string;
}

const writeLimiter = createWriteLimiter(env.WRITE_RATE_LIMIT_PER_MIN);

/**
 * Requires a valid `Authorization: Bearer <access token>` header and sets `res.locals.userId`.
 * Then applies the per-user write limit, so every authenticated route gets it without opting in.
 */
export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized();

  let payload: AccessTokenPayload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
  res.locals.userId = Number(payload.sub);
  return writeLimiter(req, res, next);
};

export const currentUserId = (locals: Record<string, unknown>): number => locals.userId as number;
