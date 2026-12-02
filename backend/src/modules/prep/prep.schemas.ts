import { z } from 'zod';

const text = z.string().trim().min(1).max(255);
const optionalId = z.number().int().positive().nullish();

// skill_id is only set by "add my gaps"; hand-written items link to a round at most.
export const createPrepItemSchema = z.object({ text, roundId: optionalId });

export const updatePrepItemSchema = z
  .object({ text, done: z.boolean(), roundId: optionalId })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

export const prepItemIdParam = z.object({ itemId: z.coerce.number().int().positive() });

export type CreatePrepItemInput = z.infer<typeof createPrepItemSchema>;
export type UpdatePrepItemInput = z.infer<typeof updatePrepItemSchema>;
