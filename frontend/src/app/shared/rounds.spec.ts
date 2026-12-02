import { fromLocalInput, toLocalInput } from './rounds';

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
