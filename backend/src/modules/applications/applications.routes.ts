import { Router } from 'express';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { idParam, validate } from '../../middleware/validate';
import { skillsService } from '../skills/skills.service';
import {
  createApplicationSchema,
  listApplicationsQuery,
  moveApplicationSchema,
  updateApplicationSchema,
} from './applications.schemas';
import { applicationsService } from './applications.service';

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);

applicationsRouter.get('/', validate({ query: listApplicationsQuery }), async (_req, res) => {
  res.json(await applicationsService.list(currentUserId(res.locals), res.locals.query));
});

applicationsRouter.post('/', validate({ body: createApplicationSchema }), async (_req, res) => {
  res
    .status(201)
    .json({ data: await applicationsService.create(currentUserId(res.locals), res.locals.body) });
});

applicationsRouter.get('/:id', validate({ params: idParam }), async (_req, res) => {
  res.json({ data: await applicationsService.get(currentUserId(res.locals), res.locals.params.id) });
});

applicationsRouter.patch(
  '/:id',
  validate({ params: idParam, body: updateApplicationSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.json({ data: await applicationsService.update(currentUserId(res.locals), params.id, body) });
  },
);

applicationsRouter.patch(
  '/:id/move',
  validate({ params: idParam, body: moveApplicationSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.json({ data: await applicationsService.move(currentUserId(res.locals), params.id, body) });
  },
);

applicationsRouter.get('/:id/skill-gap', validate({ params: idParam }), async (_req, res) => {
  const userId = currentUserId(res.locals);
  await applicationsService.get(userId, res.locals.params.id); // 404 if not mine
  res.json({ data: await skillsService.gapForApplication(userId, res.locals.params.id) });
});

applicationsRouter.delete('/:id', validate({ params: idParam }), async (_req, res) => {
  await applicationsService.remove(currentUserId(res.locals), res.locals.params.id);
  res.status(204).end();
});
