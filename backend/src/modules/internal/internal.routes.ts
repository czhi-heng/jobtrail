import { timingSafeEqual } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { env } from '../../config/env';
import { seedDemo } from '../../db/seed';
import { AppError } from '../../utils/AppError';

/**
 * Endpoints for scheduled jobs, not for users. On Vercel there is no server crontab, so Vercel Cron
 * calls these with `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET they don't exist (404).
 */
export const internalRouter = Router();

const requireCronSecret: RequestHandler = (req, _res, next) => {
  if (!env.CRON_SECRET) throw AppError.notFound(`Route ${req.method} ${req.originalUrl}`);
  const given = Buffer.from(req.headers.authorization ?? '');
  const expected = Buffer.from(`Bearer ${env.CRON_SECRET}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw AppError.unauthorized('Invalid cron secret');
  }
  next();
};

/** Nightly: put the public demo account back to its seeded state. Vercel Cron sends GET. */
internalRouter.get('/reset-demo', requireCronSecret, async (_req, res) => {
  res.json({ data: await seedDemo() });
});
