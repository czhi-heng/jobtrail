import type { PoolConnection } from 'mysql2/promise';
import { execute, query, withTransaction } from '../../db/pool';
import type { ExtractedSkill } from './skill-extractor';
import type { SkillCategory } from './skills.dictionary';

export interface SkillRow {
  id: number;
  slug: string;
  name: string;
  category: SkillCategory;
}

export interface SkillGapRow extends SkillRow {
  mentions: number;
  rating: number | null;
}

export interface SkillInsightRow extends SkillRow {
  demand: number; // number of my applications that mention the skill
  rating: number | null;
}

export const skillsRepository = {
  listAll(): Promise<SkillRow[]> {
    return query<SkillRow>('SELECT id, slug, name, category FROM skills ORDER BY category, name');
  },

  /** Replace the detected skills for one application (used whenever its JD changes). */
  async replaceApplicationSkills(conn: PoolConnection, applicationId: number, skills: ExtractedSkill[]) {
    await execute(
      'DELETE FROM application_skills WHERE application_id = :applicationId',
      { applicationId },
      conn,
    );
    if (skills.length === 0) return;

    const [idRows] = await conn.query('SELECT id, slug FROM skills WHERE slug IN (?)', [
      skills.map((s) => s.slug),
    ]);
    const idBySlug = new Map((idRows as { id: number; slug: string }[]).map((r) => [r.slug, r.id]));
    const values = skills
      .filter((s) => idBySlug.has(s.slug))
      .map((s) => [applicationId, idBySlug.get(s.slug), s.mentions]);
    if (values.length > 0) {
      await conn.query('INSERT INTO application_skills (application_id, skill_id, mentions) VALUES ?', [
        values,
      ]);
    }
  },

  /** Skills required by one application, joined with how confident I am in each. */
  skillGapForApplication(userId: number, applicationId: number): Promise<SkillGapRow[]> {
    return query<SkillGapRow>(
      `SELECT s.id, s.slug, s.name, s.category, aps.mentions, us.rating
       FROM application_skills aps
       JOIN applications a ON a.id = aps.application_id AND a.user_id = :userId
       JOIN skills s       ON s.id = aps.skill_id
       LEFT JOIN user_skills us ON us.skill_id = s.id AND us.user_id = :userId
       WHERE aps.application_id = :applicationId
       ORDER BY aps.mentions DESC, s.name`,
      { userId, applicationId },
    );
  },

  listUserSkills(userId: number): Promise<(SkillRow & { rating: number })[]> {
    return query(
      `SELECT s.id, s.slug, s.name, s.category, us.rating
       FROM user_skills us JOIN skills s ON s.id = us.skill_id
       WHERE us.user_id = :userId
       ORDER BY us.rating DESC, s.name`,
      { userId },
    );
  },

  /** Bulk upsert ratings; rating = null removes the skill from my profile. */
  async setUserSkills(userId: number, ratings: { skillId: number; rating: number | null }[]) {
    await withTransaction(async (conn) => {
      const toDelete = ratings.filter((r) => r.rating === null).map((r) => r.skillId);
      const toUpsert = ratings.filter((r) => r.rating !== null).map((r) => [userId, r.skillId, r.rating]);
      if (toDelete.length > 0) {
        await conn.query('DELETE FROM user_skills WHERE user_id = ? AND skill_id IN (?)', [userId, toDelete]);
      }
      if (toUpsert.length > 0) {
        await conn.query(
          `INSERT INTO user_skills (user_id, skill_id, rating) VALUES ?
           ON DUPLICATE KEY UPDATE rating = VALUES(rating)`,
          [toUpsert],
        );
      }
    });
  },

  async countExistingSkills(ids: number[]): Promise<number> {
    if (ids.length === 0) return 0;
    const [{ n }] = await query<{ n: number }>('SELECT COUNT(*) AS n FROM skills WHERE id IN (?)', [ids]);
    return Number(n);
  },

  /**
   * The Skill Radar query: across all my (non-archived) applications, how often is each skill
   * demanded, and how does that compare with my own rating?
   */
  async insights(
    userId: number,
    includeRejected: boolean,
  ): Promise<{ rows: SkillInsightRow[]; totalApplications: number }> {
    const statusFilter = includeRejected ? '' : `AND a.status <> 'rejected'`;
    const rows = await query<SkillInsightRow>(
      `SELECT s.id, s.slug, s.name, s.category,
              COUNT(DISTINCT a.id) AS demand,
              us.rating
       FROM applications a
       JOIN application_skills aps ON aps.application_id = a.id
       JOIN skills s               ON s.id = aps.skill_id
       LEFT JOIN user_skills us    ON us.skill_id = s.id AND us.user_id = a.user_id
       WHERE a.user_id = :userId ${statusFilter}
       GROUP BY s.id, s.slug, s.name, s.category, us.rating
       ORDER BY demand DESC, s.name`,
      { userId },
    );
    const [{ total }] = await query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM applications a
       WHERE a.user_id = :userId ${statusFilter}
         AND EXISTS (SELECT 1 FROM application_skills aps WHERE aps.application_id = a.id)`,
      { userId },
    );
    return { rows, totalApplications: Number(total) };
  },
};
