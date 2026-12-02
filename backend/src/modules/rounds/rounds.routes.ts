import { Router } from 'express';
import { currentUserId, requireAuth } from '../../middleware/auth';
import { idParam, validate } from '../../middleware/validate';
import { createRoundSchema, roundIdParam, updateRoundSchema } from './rounds.schemas';
import { roundsService } from './rounds.service';

/** Mounted at /api/v1: rounds are listed/created under an application, edited by their own id. */
export const roundsRouter = Router();

roundsRouter.get(
  '/applications/:id/rounds',
  requireAuth,
  validate({ params: idParam }),
  async (_req, res) => {
    res.json({ data: await roundsService.list(currentUserId(res.locals), res.locals.params.id) });
  },
);

roundsRouter.post(
  '/applications/:id/rounds',
  requireAuth,
  validate({ params: idParam, body: createRoundSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.status(201).json({ data: await roundsService.create(currentUserId(res.locals), params.id, body) });
  },
);

roundsRouter.patch(
  '/rounds/:roundId',
  requireAuth,
  validate({ params: roundIdParam, body: updateRoundSchema }),
  async (_req, res) => {
    const { params, body } = res.locals;
    res.json({ data: await roundsService.update(currentUserId(res.locals), params.roundId, body) });
  },
);

roundsRouter.delete(
  '/rounds/:roundId',
  requireAuth,
  validate({ params: roundIdParam }),
  async (_req, res) => {
    await roundsService.remove(currentUserId(res.locals), res.locals.params.roundId);
    res.status(204).end();
  },
);
