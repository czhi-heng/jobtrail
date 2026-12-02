import { ApplicationStatus, RoundOutcome, RoundType, STATUSES } from '../core/models';

export const ROUND_TYPE_LABELS: Record<RoundType, string> = {
  recruiter_call: 'Recruiter call',
  online_assessment: 'Online assessment',
  technical: 'Technical interview',
  live_coding: 'Live coding',
  system_design: 'System design',
  behavioural: 'Behavioural interview',
  final: 'Final round',
  other: 'Other',
};

export const OUTCOME_META: Record<RoundOutcome, { label: string; badge: string; dot: string }> = {
  pending: { label: 'Pending', badge: 'bg-slate-100 text-slate-700', dot: 'bg-slate-300' },
  passed: { label: 'Passed', badge: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500' },
  failed: { label: 'Failed', badge: 'bg-rose-100 text-rose-700', dot: 'bg-rose-400' },
  cancelled: { label: 'Cancelled', badge: 'bg-slate-100 text-slate-500', dot: 'bg-slate-300' },
};

/** ISO timestamp → value for `<input type="datetime-local">` in the user's local time zone. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/** `<input type="datetime-local">` value (local time) → ISO timestamp in UTC for the API. */
export function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

/**
 * After a round is added, which stage should the application probably be in?
 * An online assessment means "Assessment"; any conversation with the company means "Interview".
 * Only ever suggests moving forward, and never touches offers or rejections.
 */
export function suggestedStage(
  roundType: RoundType,
  current: ApplicationStatus,
): ApplicationStatus | null {
  if (current === 'offer' || current === 'rejected' || roundType === 'other') return null;
  const target: ApplicationStatus = roundType === 'online_assessment' ? 'assessment' : 'interview';
  return STATUSES.indexOf(target) > STATUSES.indexOf(current) ? target : null;
}
