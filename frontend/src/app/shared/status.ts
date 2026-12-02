import { ApplicationStatus, GapStatus } from '../core/models';

export const STATUS_META: Record<ApplicationStatus, { label: string; dot: string; badge: string }> =
  {
    wishlist: { label: 'Wishlist', dot: 'bg-slate-400', badge: 'bg-slate-100 text-slate-700' },
    applied: { label: 'Applied', dot: 'bg-sky-500', badge: 'bg-sky-100 text-sky-800' },
    assessment: {
      label: 'Assessment',
      dot: 'bg-violet-500',
      badge: 'bg-violet-100 text-violet-800',
    },
    interview: { label: 'Interview', dot: 'bg-amber-500', badge: 'bg-amber-100 text-amber-800' },
    offer: { label: 'Offer', dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-800' },
    rejected: { label: 'Rejected', dot: 'bg-rose-400', badge: 'bg-rose-100 text-rose-700' },
  };

export const GAP_META: Record<GapStatus, { label: string; badge: string }> = {
  strong: { label: 'Strong', badge: 'bg-emerald-100 text-emerald-800' },
  ok: { label: 'OK', badge: 'bg-sky-100 text-sky-800' },
  gap: { label: 'Gap', badge: 'bg-rose-100 text-rose-700' },
  unrated: { label: 'Not rated', badge: 'bg-slate-100 text-slate-600' },
};
