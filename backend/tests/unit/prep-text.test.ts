import { describe, expect, it } from 'vitest';
import { prepTextForSkill } from '../../src/modules/prep/prep.service';

describe('prepTextForSkill', () => {
  it('asks to revise a skill rated as a gap', () => {
    expect(prepTextForSkill({ name: 'Angular', status: 'gap' })).toBe('Revise Angular');
  });

  it('asks to check a skill that has not been rated yet', () => {
    expect(prepTextForSkill({ name: 'MariaDB', status: 'unrated' })).toBe('Check how well you know MariaDB');
  });
});
