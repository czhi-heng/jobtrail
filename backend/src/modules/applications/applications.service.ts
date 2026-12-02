import { withTransaction } from '../../db/pool';
import { AppError } from '../../utils/AppError';
import { extractSkills } from '../skills/skill-extractor';
import { skillsRepository } from '../skills/skills.repository';
import { skillsService } from '../skills/skills.service';
import { applicationsRepository, COLUMN_MAP, type ApplicationRow } from './applications.repository';
import type {
  CreateApplicationInput,
  ListApplicationsQuery,
  MoveApplicationInput,
  UpdateApplicationInput,
} from './applications.schemas';
import { toIsoUtc } from '../../utils/dates';

/** DB row (snake_case) → API shape (camelCase). */
export const toApplicationDto = (r: ApplicationRow) => ({
  id: r.id,
  company: r.company,
  roleTitle: r.role_title,
  status: r.status,
  position: r.position,
  jobUrl: r.job_url,
  location: r.location,
  salaryMin: r.salary_min,
  salaryMax: r.salary_max,
  jdText: r.jd_text ?? undefined,
  notes: r.notes ?? undefined,
  appliedAt: r.applied_at,
  skillCount: r.skill_count !== undefined ? Number(r.skill_count) : undefined,
  createdAt: toIsoUtc(r.created_at),
  updatedAt: toIsoUtc(r.updated_at),
});

const toColumns = (input: Partial<CreateApplicationInput>) => {
  const data: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COLUMN_MAP)) {
    const value = input[key as keyof typeof input];
    if (value !== undefined) data[column] = value;
  }
  return data;
};

export const applicationsService = {
  async list(userId: number, q: ListApplicationsQuery) {
    const { rows, total } = await applicationsRepository.list(userId, q);
    return {
      data: rows.map(toApplicationDto),
      meta: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) },
    };
  },

  async get(userId: number, id: number) {
    const row = await applicationsRepository.findById(userId, id);
    if (!row) throw AppError.notFound('Application');
    const skillGap = await skillsService.gapForApplication(userId, id);
    return { ...toApplicationDto(row), skillGap };
  },

  async create(userId: number, input: CreateApplicationInput) {
    const id = await withTransaction(async (conn) => {
      const position = await applicationsRepository.nextPosition(conn, userId, input.status);
      const newId = await applicationsRepository.insert(conn, userId, { ...toColumns(input), position });
      if (input.jdText) {
        await skillsRepository.replaceApplicationSkills(conn, newId, extractSkills(input.jdText));
      }
      return newId;
    });
    return this.get(userId, id);
  },

  async update(userId: number, id: number, input: UpdateApplicationInput) {
    await withTransaction(async (conn) => {
      const existing = await applicationsRepository.findById(userId, id, conn, true);
      if (!existing) throw AppError.notFound('Application');

      const data = toColumns(input);
      // Status changes through PATCH append to the end of the target column.
      // Use the /move endpoint for precise drag-and-drop ordering.
      if (input.status && input.status !== existing.status) {
        await applicationsRepository.shiftPositions(
          conn,
          userId,
          existing.status,
          existing.position + 1,
          -1,
          id,
        );
        data.position = await applicationsRepository.nextPosition(conn, userId, input.status);
      }
      await applicationsRepository.update(conn, userId, id, data);

      if (input.jdText !== undefined) {
        await skillsRepository.replaceApplicationSkills(conn, id, extractSkills(input.jdText ?? ''));
      }
    });
    return this.get(userId, id);
  },

  /**
   * Drag-and-drop: move a card to `position` within `status`, keeping both columns
   * densely ordered (0..n-1). Runs in a transaction with a row lock to avoid races.
   */
  async move(userId: number, id: number, { status, position }: MoveApplicationInput) {
    await withTransaction(async (conn) => {
      const app = await applicationsRepository.findById(userId, id, conn, true);
      if (!app) throw AppError.notFound('Application');

      // Close the gap in the source column.
      await applicationsRepository.shiftPositions(conn, userId, app.status, app.position + 1, -1, id);

      // Clamp target position to the end of the destination column (excluding this card).
      const sameColumn = app.status === status;
      const columnSize = await applicationsRepository.countInColumn(conn, userId, status);
      const maxPosition = sameColumn ? columnSize - 1 : columnSize;
      const target = Math.min(position, maxPosition);

      // Open a gap in the destination column and drop the card in.
      await applicationsRepository.shiftPositions(conn, userId, status, target, 1, id);
      await applicationsRepository.update(conn, userId, id, { status, position: target });
    });
    const row = await applicationsRepository.findById(userId, id);
    return toApplicationDto(row!);
  },

  async remove(userId: number, id: number) {
    await withTransaction(async (conn) => {
      const app = await applicationsRepository.findById(userId, id, conn, true);
      if (!app) throw AppError.notFound('Application');
      await conn.query('DELETE FROM applications WHERE id = ? AND user_id = ?', [id, userId]);
      await applicationsRepository.shiftPositions(conn, userId, app.status, app.position + 1, -1, id);
    });
  },
};
