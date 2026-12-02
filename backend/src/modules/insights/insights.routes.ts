import { Router } from 'express';
import { z } from 'zod';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { insightsService } from './insights.service';

const upcomingQuery = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) });

/** Mounted at /api/v1/insights (the Skill Radar lives in the skills module at /insights/skills). */
export const insightsRouter = Router();
insightsRouter.use(requireAuth);

insightsRouter.get('/pipeline', async (_req, res) => {
  res.json({ data: await insightsService.pipeline(currentUserId(res.locals)) });
});

insightsRouter.get('/upcoming', validate({ query: upcomingQuery }), async (_req, res) => {
  res.json({ data: await insightsService.upcoming(currentUserId(res.locals), res.locals.query.days) });
});
