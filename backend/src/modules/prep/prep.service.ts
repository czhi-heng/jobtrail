import { withTransaction } from '../../db/pool';
import { AppError } from '../../utils/AppError';
import { applicationsRepository } from '../applications/applications.repository';
import { skillsService } from '../skills/skills.service';
import { PREP_COLUMN_MAP, prepRepository, type PrepItemRow } from './prep.repository';
import type { CreatePrepItemInput, UpdatePrepItemInput } from './prep.schemas';
import { toIsoUtc } from '../../utils/dates';

export const toPrepItemDto = (r: PrepItemRow) => ({
  id: r.id,
  applicationId: r.application_id,
  roundId: r.round_id,
  skillId: r.skill_id,
  text: r.text,
  done: Boolean(r.done),
  position: r.position,
  createdAt: toIsoUtc(r.created_at),
});

/** The checklist text generated for a skill the job needs. */
export function prepTextForSkill(skill: { name: string; status: string }): string {
  return skill.status === 'unrated' ? `Check how well you know ${skill.name}` : `Revise ${skill.name}`;
}

const toColumns = (input: UpdatePrepItemInput) => {
  const data: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(PREP_COLUMN_MAP)) {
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

async function assertRoundBelongsTo(applicationId: number, roundId: number | null | undefined) {
  if (roundId && !(await prepRepository.roundBelongsTo(applicationId, roundId))) {
    throw AppError.badRequest('roundId does not belong to this application');
  }
}

async function getMine(userId: number, itemId: number) {
  const row = await prepRepository.findById(userId, itemId);
  if (!row) throw AppError.notFound('Prep item');
  return row;
}

export const prepService = {
  async list(userId: number, applicationId: number) {
    await assertApplicationIsMine(userId, applicationId);
    return (await prepRepository.listForApplication(userId, applicationId)).map(toPrepItemDto);
  },

  async create(userId: number, applicationId: number, input: CreatePrepItemInput) {
    await assertApplicationIsMine(userId, applicationId);
    await assertRoundBelongsTo(applicationId, input.roundId);
    const position = await prepRepository.nextPosition(applicationId);
    const id = await prepRepository.insert(applicationId, {
      text: input.text,
      round_id: input.roundId ?? null,
      position,
    });
    return toPrepItemDto(await getMine(userId, id));
  },

  async update(userId: number, itemId: number, input: UpdatePrepItemInput) {
    const existing = await getMine(userId, itemId);
    await assertRoundBelongsTo(existing.application_id, input.roundId);
    await prepRepository.update(userId, itemId, toColumns(input));
    return toPrepItemDto(await getMine(userId, itemId));
  },

  async toggle(userId: number, itemId: number) {
    if (!(await prepRepository.toggle(userId, itemId))) throw AppError.notFound('Prep item');
    return toPrepItemDto(await getMine(userId, itemId));
  },

  async remove(userId: number, itemId: number) {
    if (!(await prepRepository.remove(userId, itemId))) throw AppError.notFound('Prep item');
  },

  /**
   * Turn this job's skill gaps into to-dos: one item per skill rated below 3 or not rated yet,
   * most-mentioned first. Skills that already have an item are skipped.
   */
  async createFromGaps(userId: number, applicationId: number) {
    await assertApplicationIsMine(userId, applicationId);
    const { skills } = await skillsService.gapForApplication(userId, applicationId);
    const wanted = skills.filter((s) => s.status === 'gap' || s.status === 'unrated');

    const created = await withTransaction(async (conn) => {
      const start = await prepRepository.nextPosition(applicationId, conn);
      return prepRepository.insertForSkills(
        conn,
        applicationId,
        wanted.map((s, i) => ({ skillId: s.id, text: prepTextForSkill(s), position: start + i })),
      );
    });
    const items = (await prepRepository.listForApplication(userId, applicationId)).map(toPrepItemDto);
    return { created, items };
  },
};
