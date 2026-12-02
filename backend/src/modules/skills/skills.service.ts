import { AppError } from '../../utils/AppError';
import { extractSkills } from './skill-extractor';
import { skillsRepository } from './skills.repository';

const MAX_RATING = 5;

/**
 * Gap score (0–100): how much a skill is holding me back.
 * High demand × low confidence = study this first. Unrated skills count as confidence 0.
 */
export function gapScore(demandPct: number, rating: number | null): number {
  const confidence = (rating ?? 0) / MAX_RATING;
  return Math.round(demandPct * (1 - confidence));
}

export const skillsService = {
  listAll: () => skillsRepository.listAll(),

  /** Preview which skills a JD mentions without saving anything. */
  preview: (text: string) => extractSkills(text),

  listMine: (userId: number) => skillsRepository.listUserSkills(userId),

  async setMine(userId: number, ratings: { skillId: number; rating: number | null }[]) {
    const ids = [...new Set(ratings.map((r) => r.skillId))];
    if ((await skillsRepository.countExistingSkills(ids)) !== ids.length) {
      throw AppError.badRequest('One or more skillIds do not exist');
    }
    await skillsRepository.setUserSkills(userId, ratings);
    return skillsRepository.listUserSkills(userId);
  },

  async gapForApplication(userId: number, applicationId: number) {
    const rows = await skillsRepository.skillGapForApplication(userId, applicationId);
    const rated = rows.filter((r) => r.rating !== null);
    const strong = rows.filter((r) => (r.rating ?? 0) >= 4).length;
    return {
      matchPct: rows.length ? Math.round((strong / rows.length) * 100) : null,
      ratedCount: rated.length,
      skills: rows.map((r) => ({
        ...r,
        status: r.rating === null ? 'unrated' : r.rating >= 4 ? 'strong' : r.rating >= 3 ? 'ok' : 'gap',
      })),
    };
  },

  async insights(userId: number, includeRejected: boolean) {
    const { rows, totalApplications } = await skillsRepository.insights(userId, includeRejected);
    const skills = rows
      .map((r) => {
        const demand = Number(r.demand);
        const demandPct = totalApplications ? Math.round((demand / totalApplications) * 100) : 0;
        return { ...r, demand, demandPct, gapScore: gapScore(demandPct, r.rating) };
      })
      .sort((a, b) => b.gapScore - a.gapScore || b.demand - a.demand);
    return { totalApplications, focusNext: skills.slice(0, 3).filter((s) => s.gapScore > 0), skills };
  },
};
