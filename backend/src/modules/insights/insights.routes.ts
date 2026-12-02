import { Router } from 'express';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { insightsService } from './insights.service';

/** Mounted at /api/v1/insights (the Skill Radar lives in the skills module at /insights/skills). */
export const insightsRouter = Router();
insightsRouter.use(requireAuth);

insightsRouter.get('/pipeline', async (_req, res) => {
  res.json({ data: await insightsService.pipeline(currentUserId(res.locals)) });
});
