import type { PoolConnection } from 'mysql2/promise';
import { execute, pool, query } from '../../db/pool';
import type { ApplicationStatus, ListApplicationsQuery } from './applications.schemas';

export interface ApplicationRow {
  id: number;
  user_id: number;
  company: string;
  role_title: string;
  status: ApplicationStatus;
  position: number;
  job_url: string | null;
  location: string | null;
  salary_min: number | null;
  salary_max: number | null;
  jd_text: string | null;
  notes: string | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
  skill_count?: number;
}

/** camelCase API field → snake_case column. Also acts as a whitelist for dynamic UPDATEs. */
export const COLUMN_MAP = {
  company: 'company',
  roleTitle: 'role_title',
  status: 'status',
  jobUrl: 'job_url',
  location: 'location',
  salaryMin: 'salary_min',
  salaryMax: 'salary_max',
  jdText: 'jd_text',
  notes: 'notes',
  appliedAt: 'applied_at',
} as const;

// Whitelisted ORDER BY clauses — user input never reaches SQL directly.
const SORT_SQL: Record<ListApplicationsQuery['sort'], string> = {
  position: 'a.status, a.position, a.id',
  updated: 'a.updated_at DESC, a.id DESC',
  created: 'a.created_at DESC, a.id DESC',
  company: 'a.company, a.id',
};

export const applicationsRepository = {
  async list(userId: number, q: ListApplicationsQuery): Promise<{ rows: ApplicationRow[]; total: number }> {
    const where = ['a.user_id = :userId'];
    const params: Record<string, unknown> = { userId, limit: q.limit, offset: (q.page - 1) * q.limit };
    if (q.status) {
      where.push('a.status = :status');
      params.status = q.status;
    }
    if (q.q) {
      where.push('(a.company LIKE :search OR a.role_title LIKE :search)');
      params.search = `%${q.q.replace(/[%_\\]/g, '\\$&')}%`;
    }
    const whereSql = where.join(' AND ');

    // jd_text is excluded from list queries — it can be large and the board never shows it.
    const rows = await query<ApplicationRow>(
      `SELECT a.id, a.user_id, a.company, a.role_title, a.status, a.position, a.job_url, a.location,
              a.salary_min, a.salary_max, a.applied_at, a.created_at, a.updated_at,
              (SELECT COUNT(*) FROM application_skills s WHERE s.application_id = a.id) AS skill_count
       FROM applications a
       WHERE ${whereSql}
       ORDER BY ${SORT_SQL[q.sort]}
       LIMIT :limit OFFSET :offset`,
      params,
    );
    const [{ total }] = await query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM applications a WHERE ${whereSql}`,
      params,
    );
    return { rows, total };
  },

  async findById(userId: number, id: number, conn: PoolConnection | typeof pool = pool, forUpdate = false) {
    const [rows] = await conn.query(
      `SELECT * FROM applications WHERE id = :id AND user_id = :userId ${forUpdate ? 'FOR UPDATE' : ''}`,
      { id, userId },
    );
    return (rows as ApplicationRow[])[0];
  },

  async nextPosition(conn: PoolConnection, userId: number, status: ApplicationStatus): Promise<number> {
    const [rows] = await conn.query(
      'SELECT COALESCE(MAX(position) + 1, 0) AS next FROM applications WHERE user_id = :userId AND status = :status',
      { userId, status },
    );
    return Number((rows as { next: number }[])[0].next);
  },

  async countInColumn(conn: PoolConnection, userId: number, status: ApplicationStatus): Promise<number> {
    const [rows] = await conn.query(
      'SELECT COUNT(*) AS n FROM applications WHERE user_id = :userId AND status = :status',
      { userId, status },
    );
    return Number((rows as { n: number }[])[0].n);
  },

  async insert(conn: PoolConnection, userId: number, data: Record<string, unknown>): Promise<number> {
    const columns = Object.keys(data);
    const result = await execute(
      `INSERT INTO applications (user_id, ${columns.join(', ')})
       VALUES (:userId, ${columns.map((c) => `:${c}`).join(', ')})`,
      { userId, ...data },
      conn,
    );
    return result.insertId;
  },

  async update(
    conn: PoolConnection,
    userId: number,
    id: number,
    data: Record<string, unknown>,
  ): Promise<void> {
    const columns = Object.keys(data);
    if (columns.length === 0) return;
    await execute(
      `UPDATE applications SET ${columns.map((c) => `${c} = :${c}`).join(', ')}
       WHERE id = :id AND user_id = :userId`,
      { ...data, id, userId },
      conn,
    );
  },

  /** Shift positions in a column to open or close a gap. */
  async shiftPositions(
    conn: PoolConnection,
    userId: number,
    status: ApplicationStatus,
    fromPosition: number,
    delta: 1 | -1,
    excludeId: number,
  ): Promise<void> {
    await execute(
      `UPDATE applications SET position = position + :delta
       WHERE user_id = :userId AND status = :status AND position >= :fromPosition AND id <> :excludeId`,
      { userId, status, fromPosition, delta, excludeId },
      conn,
    );
  },
};
