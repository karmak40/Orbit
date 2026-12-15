import { describe, expect, it } from '@jest/globals';

import { SCORE_MAX, SCORE_MIN } from '../scoring';
import { isDemoPersonId, SEED_DATES, SEED_PEOPLE, seedScore, withoutDemo } from '../seed';

describe('seed data', () => {
  it('computes a valid score for every seed date', () => {
    for (const date of SEED_DATES) {
      const score = seedScore(date);
      expect(score).toBeGreaterThanOrEqual(SCORE_MIN);
      expect(score).toBeLessThanOrEqual(SCORE_MAX);
    }
  });

  it('ranks the best-feeling date (d4) above the flattest one (d8)', () => {
    const byId = Object.fromEntries(SEED_DATES.map((d) => [d.id, seedScore(d)]));
    expect(byId.d4).toBeGreaterThan(byId.d8);
    // eslint-disable-next-line no-console
    console.log('seed scores:', byId);
  });
});

describe('telling sample data apart from the real journal', () => {
  const realPersonId = '3f2b9c1e-8a4d-4e6f-9b1a-2c3d4e5f6a7b';

  it('recognises every seed person, and only seed people', () => {
    for (const p of SEED_PEOPLE) expect(isDemoPersonId(p.id)).toBe(true);
    expect(isDemoPersonId(realPersonId)).toBe(false);
  });

  it('only seeds dates for seed people, so removing the people removes all sample dates', () => {
    for (const d of SEED_DATES) expect(isDemoPersonId(d.personId)).toBe(true);
  });

  it('keeps real people and their dates, drops sample people and theirs', () => {
    const people = [...SEED_PEOPLE, { id: realPersonId, name: 'Real', source: 'IRL', status: 'seeing' as const }];
    const dates = [
      ...SEED_DATES,
      { ...SEED_DATES[0], id: 'real-date', personId: realPersonId },
      // logged by the user, but about a sample person — still sample data
      { ...SEED_DATES[0], id: 'tried-it-out', personId: SEED_PEOPLE[0].id },
    ];

    const real = withoutDemo(people, dates);

    expect(real.people.map((p) => p.id)).toEqual([realPersonId]);
    expect(real.dates.map((d) => d.id)).toEqual(['real-date']);
  });
});
