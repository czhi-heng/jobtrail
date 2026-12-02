import { Router } from 'express';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { idParam, validate } from '../../middleware/validate';
import { createPrepItemSchema, prepItemIdParam, updatePrepItemSchema } from './prep.schemas';
import { prepService } from './prep.service';

/** Mounted at /api/v1: listed/created under an application, changed by their own id. */
export const prepRouter = Router();

prepRouter.get(
  '/applications/:id/prep-items',
  requireAuth,
  validate({ params: idParam }),
  async (_req, res) => {
    res.json({ data: await prepService.list(currentUserId(res.locals), res.locals.params.id) });
  },
);

prepRouter.post(
  '/applications/:id/prep-items',
  requireAuth,
  validate({ params: idParam, body: createPrepItemSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.status(201).json({ data: await prepService.create(currentUserId(res.locals), params.id, body) });
  },
);

prepRouter.post(
  '/applications/:id/prep-items/from-gaps',
  requireAuth,
  validate({ params: idParam }),
  async (_req, res) => {
    const result = await prepService.createFromGaps(currentUserId(res.locals), res.locals.params.id);
    res.status(result.created > 0 ? 201 : 200).json({ data: result });
  },
);

prepRouter.patch(
  '/prep-items/:itemId',
  requireAuth,
  validate({ params: prepItemIdParam, body: updatePrepItemSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.json({ data: await prepService.update(currentUserId(res.locals), params.itemId, body) });
  },
);

prepRouter.patch(
  '/prep-items/:itemId/toggle',
  requireAuth,
  validate({ params: prepItemIdParam }),
  async (_req, res) => {
    res.json({ data: await prepService.toggle(currentUserId(res.locals), res.locals.params.itemId) });
  },
);

prepRouter.delete(
  '/prep-items/:itemId',
  requireAuth,
  validate({ params: prepItemIdParam }),
  async (_req, res) => {
    await prepService.remove(currentUserId(res.locals), res.locals.params.itemId);
    res.status(204).end();
  },
);
