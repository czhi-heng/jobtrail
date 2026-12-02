import { z } from 'zod';

export const APPLICATION_STATUSES = [
  'wishlist',
  'applied',
  'assessment',
  'interview',
  'offer',
  'rejected',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === '' ? null : v));

const baseFields = {
  company: z.string().trim().min(1).max(150),
  roleTitle: z.string().trim().min(1).max(150),
  status: z.enum(APPLICATION_STATUSES).default('wishlist'),
  jobUrl: z
    .url()
    .max(500)
    .nullish()
    .or(z.literal('').transform(() => null)),
  location: optionalText(150),
  salaryMin: z.number().int().nonnegative().nullish(),
  salaryMax: z.number().int().nonnegative().nullish(),
  jdText: optionalText(50_000),
  notes: optionalText(10_000),
  appliedAt: z.iso.date().nullish(),
};

const salaryRangeValid = (d: { salaryMin?: number | null; salaryMax?: number | null }) =>
  d.salaryMin == null || d.salaryMax == null || d.salaryMin <= d.salaryMax;
const salaryRangeMessage = { message: 'salaryMin must be ≤ salaryMax', path: ['salaryMax'] };

export const createApplicationSchema = z.object(baseFields).refine(salaryRangeValid, salaryRangeMessage);

export const updateApplicationSchema = z
  .object(baseFields)
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' })
  .refine(salaryRangeValid, salaryRangeMessage);

export const moveApplicationSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  position: z.number().int().nonnegative(),
});

export const listApplicationsQuery = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['position', 'updated', 'created', 'company']).default('position'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type MoveApplicationInput = z.infer<typeof moveApplicationSchema>;
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuery>;
