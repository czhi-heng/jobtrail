export const STATUSES = [
  'wishlist',
  'applied',
  'assessment',
  'interview',
  'offer',
  'rejected',
] as const;
export type ApplicationStatus = (typeof STATUSES)[number];

export interface User {
  id: number;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export interface Application {
  id: number;
  company: string;
  roleTitle: string;
  status: ApplicationStatus;
  position: number;
  jobUrl: string | null;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  appliedAt: string | null;
  skillCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type SkillCategory =
  'language' | 'frontend' | 'backend' | 'database' | 'devops' | 'cloud' | 'testing' | 'practice';

export interface Skill {
  id: number;
  slug: string;
  name: string;
  category: SkillCategory;
}

export interface ExtractedSkill {
  slug: string;
  name: string;
  category: SkillCategory;
  mentions: number;
}

export type GapStatus = 'strong' | 'ok' | 'gap' | 'unrated';

export interface SkillGap {
  matchPct: number | null;
  ratedCount: number;
  skills: (Skill & { mentions: number; rating: number | null; status: GapStatus })[];
}

export interface ApplicationDetail extends Application {
  jdText?: string;
  notes?: string;
  skillGap: SkillGap;
}

export type ApplicationInput = Partial<
  Pick<
    ApplicationDetail,
    | 'company'
    | 'roleTitle'
    | 'status'
    | 'jobUrl'
    | 'location'
    | 'salaryMin'
    | 'salaryMax'
    | 'appliedAt'
    | 'jdText'
    | 'notes'
  >
>;

export interface SkillInsight extends Skill {
  demand: number;
  demandPct: number;
  rating: number | null;
  gapScore: number;
}

export interface SkillInsights {
  totalApplications: number;
  focusNext: SkillInsight[];
  skills: SkillInsight[];
}

export interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
    /** Matches the X-Request-Id header and the server logs. */
    requestId?: string;
  };
}

export const ROUND_TYPES = [
  'recruiter_call',
  'online_assessment',
  'technical',
  'live_coding',
  'system_design',
  'behavioural',
  'final',
  'other',
] as const;
export type RoundType = (typeof ROUND_TYPES)[number];

export const ROUND_OUTCOMES = ['pending', 'passed', 'failed', 'cancelled'] as const;
export type RoundOutcome = (typeof ROUND_OUTCOMES)[number];

export interface Round {
  id: number;
  applicationId: number;
  roundType: RoundType;
  title: string;
  /** ISO 8601 in UTC, or null while not scheduled. */
  scheduledAt: string | null;
  durationMin: number | null;
  outcome: RoundOutcome;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type RoundInput = Partial<
  Pick<Round, 'roundType' | 'title' | 'scheduledAt' | 'durationMin' | 'outcome' | 'notes'>
>;

export interface PrepItem {
  id: number;
  applicationId: number;
  roundId: number | null;
  /** Set when the item was generated from a skill gap. */
  skillId: number | null;
  text: string;
  done: boolean;
  position: number;
  createdAt: string;
}

export type FunnelStage = 'applied' | 'assessment' | 'interview' | 'offer';

export interface Pipeline {
  total: number;
  byStatus: Record<ApplicationStatus, number>;
  /** Last 12 ISO weeks, oldest first, zero-filled. */
  weekly: { weekStart: string; yearWeek: number; applications: number }[];
  funnel: { stage: FunnelStage; count: number; pct: number | null }[];
  responseRate: number | null;
  medianDaysToFirstRound: number | null;
  firstRoundSample: number;
}

export interface UpcomingRound {
  id: number;
  applicationId: number;
  company: string;
  roleTitle: string;
  applicationStatus: ApplicationStatus;
  roundType: RoundType;
  title: string;
  scheduledAt: string;
  durationMin: number | null;
  outcome: RoundOutcome;
}
