import { describe, expect, it } from 'vitest';
import { gapScore } from '../../src/modules/skills/skills.service';

describe('gapScore', () => {
  it('is the full demand when the skill is unrated', () => {
    expect(gapScore(80, null)).toBe(80);
  });
  it('is zero when I am an expert', () => {
    expect(gapScore(80, 5)).toBe(0);
  });
  it('scales with confidence', () => {
    expect(gapScore(100, 2)).toBe(60);
    expect(gapScore(50, 4)).toBe(10);
  });
});
