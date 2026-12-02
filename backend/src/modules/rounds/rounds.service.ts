import { AppError } from '../../utils/AppError';
import { applicationsRepository } from '../applications/applications.repository';
import { ROUND_COLUMN_MAP, roundsRepository, type RoundRow } from './rounds.repository';
import { ROUND_LABELS, type CreateRoundInput, type UpdateRoundInput } from './rounds.schemas';

/** MariaDB DATETIME (UTC, "YYYY-MM-DD HH:MM:SS") → ISO 8601 string the browser can parse. */
export const toIsoUtc = (value: string | null) => (value ? `${value.replace(' ', 'T')}Z` : null);

export const toRoundDto = (r: RoundRow) => ({
  id: r.id,
  applicationId: r.application_id,
  roundType: r.round_type,
  title: r.title,
  scheduledAt: toIsoUtc(r.scheduled_at),
  durationMin: r.duration_min,
  outcome: r.outcome,
  notes: r.notes,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toColumns = (input: Partial<CreateRoundInput>) => {
  const data: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(ROUND_COLUMN_MAP)) {
    const value = input[key as keyof typeof input];
    if (value !== undefined) data[column] = value;
  }
  return data;
};

async function assertApplicationIsMine(userId: number, applicationId: number) {
  if (!(await applicationsRepository.findById(userId, applicationId))) {
    throw AppError.notFound('Application');
  }
}

export const roundsService = {
  async list(userId: number, applicationId: number) {
    await assertApplicationIsMine(userId, applicationId);
    const rows = await roundsRepository.listForApplication(userId, applicationId);
    return rows.map(toRoundDto);
  },

  async create(userId: number, applicationId: number, input: CreateRoundInput) {
    await assertApplicationIsMine(userId, applicationId);
    const title = input.title ?? ROUND_LABELS[input.roundType];
    const id = await roundsRepository.insert(applicationId, toColumns({ ...input, title }));
    return toRoundDto((await roundsRepository.findById(userId, id))!);
  },

  async update(userId: number, roundId: number, input: UpdateRoundInput) {
    if (!(await roundsRepository.findById(userId, roundId))) throw AppError.notFound('Round');
    await roundsRepository.update(userId, roundId, toColumns(input));
    return toRoundDto((await roundsRepository.findById(userId, roundId))!);
  },

  async remove(userId: number, roundId: number) {
    if (!(await roundsRepository.remove(userId, roundId))) throw AppError.notFound('Round');
  },
};
