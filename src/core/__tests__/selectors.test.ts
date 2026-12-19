import { describe, expect, it } from '@jest/globals';

import { nameLabels, type DateLog, type Person } from '../model';
import { datesWithPerson, dayLabel, historyByMonth, peopleWithStats } from '../selectors';

function person(id: string, name: string): Person {
  return { id, name, source: null, status: 'talking', note: '', createdAt: '', updatedAt: '' };
}

function date(id: string, personId: string, day: string, score: number): DateLog {
  return {
    id,
    personId,
    activity: 'Coffee',
    day,
    score,
    note: '',
    answers: {},
    createdAt: day,
    updatedAt: day,
  };
}

describe('peopleWithStats', () => {
  it('reports no dates as null average and "none" trend', () => {
    const [stats] = peopleWithStats([person('a', 'Alex')], []);
    expect(stats.dateCount).toBe(0);
    expect(stats.avgScore).toBeNull();
    expect(stats.trend).toBe('none');
  });

  it('averages scores and detects an upward trend from the last two dates', () => {
    const dates = [date('d1', 'a', '2026-07-01', 60), date('d2', 'a', '2026-07-10', 80)];
    const [stats] = peopleWithStats([person('a', 'Alex')], dates);
    expect(stats.avgScore).toBe(70);
    expect(stats.trend).toBe('up');
    expect(stats.lastDay).toBe('2026-07-10');
  });

  it('detects a downward trend regardless of input order', () => {
    const dates = [date('d2', 'a', '2026-07-10', 50), date('d1', 'a', '2026-07-01', 80)];
    const [stats] = peopleWithStats([person('a', 'Alex')], dates);
    expect(stats.trend).toBe('down');
  });
});

describe('datesWithPerson', () => {
  it('attaches the person name and initial, newest first', () => {
    const people = [person('a', 'Alex'), person('b', 'Blair')];
    const dates = [date('d1', 'a', '2026-07-01', 60), date('d2', 'b', '2026-07-10', 80)];
    const out = datesWithPerson(dates, people);
    expect(out[0]).toMatchObject({ id: 'd2', personName: 'Blair', personInitial: 'B' });
    expect(out[1]).toMatchObject({ id: 'd1', personName: 'Alex', personInitial: 'A' });
  });

  it('falls back gracefully if the person was deleted', () => {
    const [row] = datesWithPerson([date('d1', 'missing', '2026-07-01', 60)], []);
    expect(row.personName).toBe('Someone');
  });
});

describe('historyByMonth', () => {
  it('groups by calendar month, preserving encounter order', () => {
    const people = [person('a', 'Alex')];
    const dates = datesWithPerson(
      [date('d1', 'a', '2026-06-28', 70), date('d2', 'a', '2026-07-18', 90)],
      people
    );
    const groups = historyByMonth(dates);
    expect(groups.map((g) => g.month)).toEqual(['July 2026', 'June 2026']);
    expect(groups[0].items).toHaveLength(1);
  });
});

describe('dayLabel', () => {
  it('formats as short month + day', () => {
    expect(dayLabel('2026-07-18')).toBe('Jul 18');
  });
});

describe('hide names', () => {
  const people = [person('a', 'Alex'), person('m', 'Maya'), person('i', 'Mia'), person('j', 'jordan ')];

  it('shows full names when the setting is off', () => {
    expect([...nameLabels(people, false).values()]).toEqual(['Alex', 'Maya', 'Mia', 'jordan ']);
  });

  it('shows initials, growing only where two would collide', () => {
    expect(Object.fromEntries(nameLabels(people, true))).toEqual({ a: 'A', m: 'Ma', i: 'Mi', j: 'J' });
  });

  it('a name that is a prefix of another still gets a distinct label', () => {
    const labels = nameLabels([person('1', 'Sam'), person('2', 'Samantha')], true);
    expect(labels.get('1')).toBe('Sam');
    expect(labels.get('2')).toBe('Sama');
  });

  it('identical names stay identical rather than growing to the full name', () => {
    const labels = nameLabels([person('1', 'Alex'), person('2', 'alex')], true);
    expect([...labels.values()]).toEqual(['A', 'A']);
  });

  it('lists and date rows get the masked label; the raw name stays for the profile', () => {
    const dates = [date('d1', 'm', '2026-12-01', 80)];
    const [row] = datesWithPerson(dates, people, true);
    expect(row.personName).toBe('Ma');
    const maya = peopleWithStats(people, dates, true).find((p) => p.id === 'm')!;
    expect(maya.label).toBe('Ma');
    expect(maya.name).toBe('Maya');
  });

  it('nothing in a masked date row still carries the full name', () => {
    const [row] = datesWithPerson([date('d1', 'm', '2026-12-01', 80)], people, true);
    expect(JSON.stringify(row)).not.toContain('Maya');
  });
});
