import { z } from 'zod';

export const ROUND_TYPES = [
  'recruiter_call',
  'online_assessment',
  'technical',
  'live_coding',
  'system_design',
  'behavioural',
  'final',
  'other',
] as const;
export type RoundType = (typeof ROUND_TYPES)[number];

export const ROUND_OUTCOMES = ['pending', 'passed', 'failed', 'cancelled'] as const;
export type RoundOutcome = (typeof ROUND_OUTCOMES)[number];

/** Default title when the user doesn't type one ("Online assessment", "Live coding" …). */
export const ROUND_LABELS: Record<RoundType, string> = {
  recruiter_call: 'Recruiter call',
  online_assessment: 'Online assessment',
  technical: 'Technical interview',
  live_coding: 'Live coding',
  system_design: 'System design',
  behavioural: 'Behavioural interview',
  final: 'Final round',
  other: 'Other',
};

const fields = {
  roundType: z.enum(ROUND_TYPES),
  title: z.string().trim().min(1).max(150),
  // Any ISO 8601 datetime with an offset ("2026-12-05T09:30:00+08:00"); stored as UTC.
  scheduledAt: z.iso
    .datetime({ offset: true })
    .transform((v) => new Date(v))
    .nullish(),
  durationMin: z.number().int().min(1).max(1440).nullish(),
  outcome: z.enum(ROUND_OUTCOMES),
  notes: z
    .string()
    .trim()
    .max(10_000)
    .nullish()
    .transform((v) => (v === '' ? null : v)),
};

export const createRoundSchema = z.object({
  ...fields,
  title: fields.title.optional(),
  outcome: fields.outcome.default('pending'),
});

export const updateRoundSchema = z
  .object(fields)
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

export const roundIdParam = z.object({ roundId: z.coerce.number().int().positive() });

export type CreateRoundInput = z.infer<typeof createRoundSchema>;
export type UpdateRoundInput = z.infer<typeof updateRoundSchema>;
