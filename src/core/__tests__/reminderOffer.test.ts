import { DEFAULT_SETTINGS, shouldOfferReminders, type Settings } from '../model';

const onboarded: Settings = { ...DEFAULT_SETTINGS, onboardedAt: '2026-12-01T10:00:00Z' };

describe('shouldOfferReminders (U9)', () => {
  test('reminders start off — nothing is "on" before the user said yes', () => {
    expect(DEFAULT_SETTINGS.reminders.postDate).toBe(false);
    expect(DEFAULT_SETTINGS.reminders.weekly).toBe(false);
  });

  test('offered once, after the first date the user logged', () => {
    expect(shouldOfferReminders(onboarded, 0, false)).toBe(false);
    expect(shouldOfferReminders(onboarded, 1, false)).toBe(true);
  });

  test('never before onboarding, over sample data, or after an answer', () => {
    expect(shouldOfferReminders(DEFAULT_SETTINGS, 1, false)).toBe(false);
    expect(shouldOfferReminders(onboarded, 8, true)).toBe(false);
    expect(shouldOfferReminders({ ...onboarded, remindersOfferedAt: '2026-12-02T10:00:00Z' }, 3, false)).toBe(false);
  });

  test('not when reminders were already turned on in Settings', () => {
    expect(shouldOfferReminders({ ...onboarded, reminders: { ...onboarded.reminders, postDate: true } }, 2, false)).toBe(false);
  });
});
