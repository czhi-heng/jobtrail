import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

export interface AccessTokenPayload {
  sub: string; // user id
  email: string;
}

/** Requires a valid `Authorization: Bearer <access token>` header and sets `res.locals.userId`. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw AppError.unauthorized();

  try {
    const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    res.locals.userId = Number(payload.sub);
    next();
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
};

export const currentUserId = (locals: Record<string, unknown>): number => locals.userId as number;
