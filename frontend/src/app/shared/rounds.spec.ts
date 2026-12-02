import { fromLocalInput, suggestedStage, toLocalInput } from './rounds';

describe('datetime-local helpers', () => {
  it('round-trips a local time through UTC', () => {
    const iso = fromLocalInput('2026-12-05T09:30')!;
    expect(iso).toMatch(/Z$/);
    expect(toLocalInput(iso)).toBe('2026-12-05T09:30');
  });

  it('treats empty values as unscheduled', () => {
    expect(fromLocalInput('')).toBeNull();
    expect(toLocalInput(null)).toBe('');
  });
});

describe('suggestedStage', () => {
  it('moves an applied application to Assessment for an online assessment', () => {
    expect(suggestedStage('online_assessment', 'applied')).toBe('assessment');
  });

  it('moves to Interview for interview-type rounds', () => {
    expect(suggestedStage('live_coding', 'applied')).toBe('interview');
    expect(suggestedStage('recruiter_call', 'wishlist')).toBe('interview');
    expect(suggestedStage('technical', 'assessment')).toBe('interview');
  });

  it('never moves backwards or out of a final stage', () => {
    expect(suggestedStage('online_assessment', 'interview')).toBeNull();
    expect(suggestedStage('technical', 'interview')).toBeNull();
    expect(suggestedStage('final', 'offer')).toBeNull();
    expect(suggestedStage('technical', 'rejected')).toBeNull();
  });

  it('has no opinion about "other" rounds', () => {
    expect(suggestedStage('other', 'applied')).toBeNull();
  });
});
