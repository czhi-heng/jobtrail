import { query } from '../../db/pool';
import type { ApplicationStatus } from '../applications/applications.schemas';
import type { RoundOutcome, RoundType } from '../rounds/rounds.schemas';

export interface WeekRow {
  week_start: string;
  year_week: number;
  applications: number;
}

export interface FunnelRow {
  total: number;
  applied: number;
  assessment: number;
  interview: number;
  offer: number;
  responded: number;
}

export interface UpcomingRow {
  id: number;
  application_id: number;
  company: string;
  role_title: string;
  status: ApplicationStatus;
  round_type: RoundType;
  title: string;
  scheduled_at: string;
  duration_min: number | null;
  outcome: RoundOutcome;
}

// Round types that mean "I talked to the company" (used for the interview stage of the funnel).
const INTERVIEW_ROUND_SQL = `ir.round_type NOT IN ('online_assessment', 'other')`;

export const insightsRepository = {
  countByStatus(userId: number): Promise<{ status: ApplicationStatus; n: number }[]> {
    return query(`SELECT status, COUNT(*) AS n FROM applications WHERE user_id = :userId GROUP BY status`, {
      userId,
    });
  },

  /**
   * Applications sent per ISO week for the last `weeks` weeks, zero-filled.
   * A recursive CTE generates the Monday of each week so empty weeks still appear,
   * and each week is matched with a date range (index-friendly) rather than YEARWEEK(applied_at).
   */
  weekly(userId: number, weeks: number): Promise<WeekRow[]> {
    return query<WeekRow>(
      `WITH RECURSIVE week_list AS (
         SELECT CURDATE() - INTERVAL WEEKDAY(CURDATE()) DAY AS week_start, 1 AS n
         UNION ALL
         SELECT week_start - INTERVAL 7 DAY, n + 1 FROM week_list WHERE n < :weeks
       )
       SELECT w.week_start, YEARWEEK(w.week_start, 3) AS year_week, COUNT(a.id) AS applications
       FROM week_list w
       LEFT JOIN applications a
              ON a.user_id = :userId
             AND a.applied_at >= w.week_start
             AND a.applied_at <  w.week_start + INTERVAL 7 DAY
       GROUP BY w.week_start
       ORDER BY w.week_start`,
      { userId, weeks },
    );
  },

  /**
   * How many applications reached at least each stage. There is no status history, so a stage
   * counts as reached if the current status is at or past it, or a round proves it happened
   * (an online assessment → assessment; any interview round → interview). That way a rejection
   * after the final round still counts towards the interview stage.
   */
  async funnel(userId: number): Promise<FunnelRow> {
    const [row] = await query<FunnelRow>(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(reached_applied), 0) AS applied,
              COALESCE(SUM(reached_applied AND (status IN ('assessment', 'interview', 'offer')
                                                OR has_oa OR has_interview)), 0) AS assessment,
              COALESCE(SUM(reached_applied AND (status IN ('interview', 'offer') OR has_interview)), 0)
                AS interview,
              COALESCE(SUM(status = 'offer'), 0) AS offer,
              -- Any reply counts as a response, including a rejection.
              COALESCE(SUM(reached_applied AND status <> 'applied'), 0) AS responded
       FROM (
         SELECT a.status,
                (a.status <> 'wishlist' OR a.applied_at IS NOT NULL) AS reached_applied,
                COALESCE(r.has_oa, 0) AS has_oa,
                COALESCE(r.has_interview, 0) AS has_interview
         FROM applications a
         LEFT JOIN (
           SELECT ir.application_id,
                  MAX(ir.round_type = 'online_assessment') AS has_oa,
                  MAX(${INTERVIEW_ROUND_SQL}) AS has_interview
           FROM interview_rounds ir
           JOIN applications mine ON mine.id = ir.application_id AND mine.user_id = :userId
           WHERE ir.outcome <> 'cancelled'
           GROUP BY ir.application_id
         ) r ON r.application_id = a.id
         WHERE a.user_id = :userId
       ) per_app`,
      { userId },
    );
    return row;
  },

  /** Median days from applying to the first scheduled round, using MariaDB's MEDIAN() window function. */
  async medianDaysToFirstRound(userId: number): Promise<{ median: number | null; sample: number }> {
    const rows = await query<{ median: number; sample: number }>(
      `SELECT DISTINCT MEDIAN(days) OVER () AS median, COUNT(*) OVER () AS sample
       FROM (
         SELECT DATEDIFF(MIN(r.scheduled_at), a.applied_at) AS days
         FROM applications a
         JOIN interview_rounds r ON r.application_id = a.id AND r.scheduled_at IS NOT NULL
         WHERE a.user_id = :userId AND a.applied_at IS NOT NULL
         GROUP BY a.id, a.applied_at
         HAVING days >= 0
       ) first_rounds`,
      { userId },
    );
    return rows[0]
      ? { median: Number(rows[0].median), sample: Number(rows[0].sample) }
      : { median: null, sample: 0 };
  },

  /** Rounds coming up in the next `days` days, with the company and role they belong to. */
  upcoming(userId: number, days: number): Promise<UpcomingRow[]> {
    return query<UpcomingRow>(
      `SELECT r.id, r.application_id, a.company, a.role_title, a.status,
              r.round_type, r.title, r.scheduled_at, r.duration_min, r.outcome
       FROM interview_rounds r
       JOIN applications a ON a.id = r.application_id AND a.user_id = :userId
       WHERE r.scheduled_at >= UTC_TIMESTAMP()
         AND r.scheduled_at <  UTC_TIMESTAMP() + INTERVAL :days DAY
         AND r.outcome <> 'cancelled'
       ORDER BY r.scheduled_at, r.id`,
      { userId, days },
    );
  },
};
