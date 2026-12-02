import { execute, query } from '../../db/pool';
import type { RoundOutcome, RoundType } from './rounds.schemas';

export interface RoundRow {
  id: number;
  application_id: number;
  round_type: RoundType;
  title: string;
  scheduled_at: string | null;
  duration_min: number | null;
  outcome: RoundOutcome;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/** camelCase API field → snake_case column. Also the whitelist for dynamic INSERT/UPDATE columns. */
export const ROUND_COLUMN_MAP = {
  roundType: 'round_type',
  title: 'title',
  scheduledAt: 'scheduled_at',
  durationMin: 'duration_min',
  outcome: 'outcome',
  notes: 'notes',
} as const;

// Rounds have no user_id of their own: ownership always comes from the parent application.
const SELECT_MINE = `
  SELECT r.id, r.application_id, r.round_type, r.title, r.scheduled_at, r.duration_min,
         r.outcome, r.notes, r.created_at, r.updated_at
  FROM interview_rounds r
  JOIN applications a ON a.id = r.application_id AND a.user_id = :userId`;

export const roundsRepository = {
  /** Timeline order: scheduled rounds by date, unscheduled ones last. */
  listForApplication(userId: number, applicationId: number): Promise<RoundRow[]> {
    return query<RoundRow>(
      `${SELECT_MINE}
       WHERE r.application_id = :applicationId
       ORDER BY r.scheduled_at IS NULL, r.scheduled_at, r.id`,
      { userId, applicationId },
    );
  },

  async findById(userId: number, roundId: number): Promise<RoundRow | undefined> {
    const rows = await query<RoundRow>(`${SELECT_MINE} WHERE r.id = :roundId`, { userId, roundId });
    return rows[0];
  },

  async insert(applicationId: number, data: Record<string, unknown>): Promise<number> {
    const columns = Object.keys(data);
    const result = await execute(
      `INSERT INTO interview_rounds (application_id, ${columns.join(', ')})
       VALUES (:applicationId, ${columns.map((c) => `:${c}`).join(', ')})`,
      { applicationId, ...data },
    );
    return result.insertId;
  },

  async update(userId: number, roundId: number, data: Record<string, unknown>): Promise<void> {
    const columns = Object.keys(data);
    if (columns.length === 0) return;
    await execute(
      `UPDATE interview_rounds r
       JOIN applications a ON a.id = r.application_id
       SET ${columns.map((c) => `r.${c} = :${c}`).join(', ')}
       WHERE r.id = :roundId AND a.user_id = :userId`,
      { ...data, roundId, userId },
    );
  },

  /** Returns false when the round doesn't exist or isn't mine. */
  async remove(userId: number, roundId: number): Promise<boolean> {
    const result = await execute(
      `DELETE r FROM interview_rounds r
       JOIN applications a ON a.id = r.application_id
       WHERE r.id = :roundId AND a.user_id = :userId`,
      { roundId, userId },
    );
    return result.affectedRows > 0;
  },
};
