import type { PoolConnection } from 'mysql2/promise';
import { execute, pool, query } from '../../db/pool';

export interface PrepItemRow {
  id: number;
  application_id: number;
  round_id: number | null;
  skill_id: number | null;
  text: string;
  done: number; // BOOLEAN is TINYINT(1) in MariaDB
  position: number;
  created_at: string;
}

export const PREP_COLUMN_MAP = {
  text: 'text',
  done: 'done',
  roundId: 'round_id',
  skillId: 'skill_id',
} as const;

// Ownership comes from the parent application, like interview rounds.
const SELECT_MINE = `
  SELECT p.id, p.application_id, p.round_id, p.skill_id, p.text, p.done, p.position, p.created_at
  FROM prep_items p
  JOIN applications a ON a.id = p.application_id AND a.user_id = :userId`;

export const prepRepository = {
  listForApplication(userId: number, applicationId: number): Promise<PrepItemRow[]> {
    return query<PrepItemRow>(
      `${SELECT_MINE} WHERE p.application_id = :applicationId ORDER BY p.position, p.id`,
      { userId, applicationId },
    );
  },

  async findById(userId: number, itemId: number): Promise<PrepItemRow | undefined> {
    const rows = await query<PrepItemRow>(`${SELECT_MINE} WHERE p.id = :itemId`, { userId, itemId });
    return rows[0];
  },

  /** Does this round belong to this application? (A prep item can't point at another job's round.) */
  async roundBelongsTo(applicationId: number, roundId: number): Promise<boolean> {
    const rows = await query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM interview_rounds WHERE id = :roundId AND application_id = :applicationId',
      { roundId, applicationId },
    );
    return Number(rows[0].n) > 0;
  },

  async nextPosition(applicationId: number, conn: PoolConnection | typeof pool = pool): Promise<number> {
    const [rows] = await conn.query(
      'SELECT COALESCE(MAX(position) + 1, 0) AS next FROM prep_items WHERE application_id = :applicationId',
      { applicationId },
    );
    return Number((rows as { next: number }[])[0].next);
  },

  async insert(applicationId: number, data: Record<string, unknown>): Promise<number> {
    const columns = Object.keys(data);
    const result = await execute(
      `INSERT INTO prep_items (application_id, ${columns.join(', ')})
       VALUES (:applicationId, ${columns.map((c) => `:${c}`).join(', ')})`,
      { applicationId, ...data },
    );
    return result.insertId;
  },

  /**
   * Bulk insert generated items. INSERT IGNORE + the (application_id, skill_id) unique key
   * skips skills that already have an item, so this is safe to call repeatedly.
   */
  async insertForSkills(
    conn: PoolConnection,
    applicationId: number,
    items: { skillId: number; text: string; position: number }[],
  ): Promise<number> {
    if (items.length === 0) return 0;
    const result = await execute(
      'INSERT IGNORE INTO prep_items (application_id, skill_id, text, position) VALUES ?',
      [items.map((i) => [applicationId, i.skillId, i.text, i.position])],
      conn,
    );
    return result.affectedRows;
  },

  async update(userId: number, itemId: number, data: Record<string, unknown>): Promise<void> {
    const columns = Object.keys(data);
    if (columns.length === 0) return;
    await execute(
      `UPDATE prep_items p
       JOIN applications a ON a.id = p.application_id
       SET ${columns.map((c) => `p.${c} = :${c}`).join(', ')}
       WHERE p.id = :itemId AND a.user_id = :userId`,
      { ...data, itemId, userId },
    );
  },

  /** Flip done in one statement, so two quick clicks can't race each other. */
  async toggle(userId: number, itemId: number): Promise<boolean> {
    const result = await execute(
      `UPDATE prep_items p
       JOIN applications a ON a.id = p.application_id
       SET p.done = NOT p.done
       WHERE p.id = :itemId AND a.user_id = :userId`,
      { itemId, userId },
    );
    return result.affectedRows > 0;
  },

  async remove(userId: number, itemId: number): Promise<boolean> {
    const result = await execute(
      `DELETE p FROM prep_items p
       JOIN applications a ON a.id = p.application_id
       WHERE p.id = :itemId AND a.user_id = :userId`,
      { itemId, userId },
    );
    return result.affectedRows > 0;
  },
};
