import {
  BackupError,
  buildBackupContents,
  mergeRestoredSettings,
  parseBackupContents,
} from '../backup';
import { DEFAULT_SETTINGS, type DateLog, type Person, type Settings } from '../model';

const person: Person = {
  id: 'p1', name: 'Олена 😊', source: 'Hinge', status: 'talking', note: 'n',
  createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z',
};
const date: DateLog = {
  id: 'd1', personId: 'p1', activity: 'Drinks', day: '2026-11-03', score: 80, note: 'great',
  answers: { chemistry: { kind: 'scale5', value: 4 } }, createdAt: '2026-11-03T22:00:00.000Z', updatedAt: '2026-11-03T22:00:00.000Z',
};
const contents = () =>
  buildBackupContents({ people: [person], dates: [date], questions: [], settings: DEFAULT_SETTINGS }, new Date('2026-12-17T09:00:00Z'));

const expectCode = (fn: () => unknown, code: string) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(BackupError);
    expect((e as BackupError).code).toBe(code);
    return;
  }
  throw new Error('did not throw');
};

describe('backup contents (S7)', () => {
  test('round-trips people and dates exactly, timestamps included', () => {
    const back = parseBackupContents(JSON.stringify(contents()));
    expect(back.people).toEqual([person]);
    expect(back.dates).toEqual([date]);
    expect(back.createdAt).toBe('2026-12-17T09:00:00.000Z');
  });

  test('another JSON file is "not a backup", not a crash', () => {
    expectCode(() => parseBackupContents(JSON.stringify({ exportedAt: 'x', people: [] })), 'notBackup');
  });

  test('a backup from a newer app is refused, not half-read', () => {
    expectCode(() => parseBackupContents(JSON.stringify({ ...contents(), version: 99 })), 'tooNew');
  });

  test('a date whose person is missing makes the backup damaged', () => {
    expectCode(() => parseBackupContents(JSON.stringify({ ...contents(), people: [] })), 'damaged');
  });

  test('records missing required fields are damaged', () => {
    expectCode(() => parseBackupContents(JSON.stringify({ ...contents(), dates: [{ id: 'x' }] })), 'damaged');
    expectCode(() => parseBackupContents('{'), 'damaged');
  });
});

describe('settings after a restore', () => {
  const here: Settings = {
    ...DEFAULT_SETTINGS,
    privacy: { lock: true, biometric: true, hideNames: false },
    reminders: { postDate: true, weekly: false, calendar: false },
    onboardedAt: '2026-12-01T00:00:00.000Z',
  };
  const backup: Settings = {
    ...DEFAULT_SETTINGS,
    userName: 'Kim',
    verdictTone: 'Blunt',
    language: 'de',
    privacy: { lock: false, biometric: false, hideNames: true },
    reminders: { postDate: false, weekly: true, calendar: true },
  };

  test('journal preferences come from the backup', () => {
    const s = mergeRestoredSettings(here, backup);
    expect(s.userName).toBe('Kim');
    expect(s.verdictTone).toBe('Blunt');
    expect(s.language).toBe('de');
  });

  test("this device's lock, biometrics and reminders stay as they are", () => {
    const s = mergeRestoredSettings(here, backup);
    expect(s.privacy.lock).toBe(true);
    expect(s.privacy.biometric).toBe(true);
    expect(s.reminders).toEqual(here.reminders);
    expect(s.onboardedAt).toBe(here.onboardedAt);
  });

  test('a restore never turns on a lock this device has no passcode for', () => {
    const unlocked = { ...here, privacy: { lock: false, biometric: false, hideNames: false } };
    const s = mergeRestoredSettings(unlocked, { ...backup, privacy: { lock: true, biometric: true, hideNames: false } });
    expect(s.privacy.lock).toBe(false);
    expect(s.privacy.biometric).toBe(false);
  });

  test('onboarding is per device: a fresh install still asks about the lock after a restore (U11)', () => {
    const fresh = { ...DEFAULT_SETTINGS, onboardedAt: null };
    const s = mergeRestoredSettings(fresh, { ...backup, onboardedAt: '2026-01-01T00:00:00.000Z', tourDoneAt: '2026-01-01T00:00:00.000Z' });
    expect(s.onboardedAt).toBeNull();
    expect(s.tourDoneAt).toBe('2026-01-01T00:00:00.000Z'); // they know the app; no tour again
    expect(s.userName).toBe('Kim');
  });

  test('hiding names survives from either side — a restore never makes things less private', () => {
    expect(mergeRestoredSettings(here, backup).privacy.hideNames).toBe(true);
    const hidden = { ...here, privacy: { ...here.privacy, hideNames: true } };
    expect(mergeRestoredSettings(hidden, { ...backup, privacy: { ...backup.privacy, hideNames: false } }).privacy.hideNames).toBe(true);
  });
});
