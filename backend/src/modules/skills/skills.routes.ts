import { Router } from 'express';
import { z } from 'zod';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { skillsService } from './skills.service';

const previewSchema = z.object({ text: z.string().max(50_000) });
const setMySkillsSchema = z.object({
  ratings: z
    .array(
      z.object({ skillId: z.number().int().positive(), rating: z.number().int().min(1).max(5).nullable() }),
    )
    .min(1)
    .max(200),
});
const insightsQuery = z.object({ includeRejected: z.stringbool().default(false) });

export const skillsRouter = Router();
skillsRouter.use(requireAuth);

skillsRouter.get('/skills', async (_req, res) => {
  res.json({ data: await skillsService.listAll() });
});

skillsRouter.post('/skills/extract', validate({ body: previewSchema }), (_req, res) => {
  res.json({ data: skillsService.preview(res.locals.body.text) });
});

skillsRouter.get('/me/skills', async (_req, res) => {
  res.json({ data: await skillsService.listMine(currentUserId(res.locals)) });
});

skillsRouter.put('/me/skills', validate({ body: setMySkillsSchema }), async (_req, res) => {
  res.json({ data: await skillsService.setMine(currentUserId(res.locals), res.locals.body.ratings) });
});

skillsRouter.get('/insights/skills', validate({ query: insightsQuery }), async (_req, res) => {
  res.json(await skillsService.insights(currentUserId(res.locals), res.locals.query.includeRejected));
});
