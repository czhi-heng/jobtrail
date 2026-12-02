import { APPLICATION_STATUSES, type ApplicationStatus } from '../applications/applications.schemas';
import { toIsoUtc } from '../rounds/rounds.service';
import { insightsRepository } from './insights.repository';

export const PIPELINE_WEEKS = 12;

/** Percentage rounded to a whole number; null when there is nothing to divide by. */
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

export const insightsService = {
  async pipeline(userId: number) {
    const [byStatusRows, weekly, funnelRow, firstRound] = await Promise.all([
      insightsRepository.countByStatus(userId),
      insightsRepository.weekly(userId, PIPELINE_WEEKS),
      insightsRepository.funnel(userId),
      insightsRepository.medianDaysToFirstRound(userId),
    ]);

    const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<
      ApplicationStatus,
      number
    >;
    for (const r of byStatusRows) byStatus[r.status] = Number(r.n);

    const f = Object.fromEntries(Object.entries(funnelRow).map(([k, v]) => [k, Number(v)])) as Record<
      keyof typeof funnelRow,
      number
    >;
    const stages = ['applied', 'assessment', 'interview', 'offer'] as const;

    return {
      total: f.total,
      byStatus,
      weekly: weekly.map((w) => ({
        weekStart: w.week_start,
        yearWeek: Number(w.year_week),
        applications: Number(w.applications),
      })),
      // Conversion is relative to everything that was applied for.
      funnel: stages.map((stage) => ({ stage, count: f[stage], pct: pct(f[stage], f.applied) })),
      responseRate: pct(f.responded, f.applied),
      medianDaysToFirstRound: firstRound.median,
      firstRoundSample: firstRound.sample,
    };
  },

  async upcoming(userId: number, days: number) {
    const rows = await insightsRepository.upcoming(userId, days);
    return rows.map((r) => ({
      id: r.id,
      applicationId: r.application_id,
      company: r.company,
      roleTitle: r.role_title,
      applicationStatus: r.status,
      roundType: r.round_type,
      title: r.title,
      scheduledAt: toIsoUtc(r.scheduled_at),
      durationMin: r.duration_min,
      outcome: r.outcome,
    }));
  },
};
