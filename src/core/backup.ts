/**
 * What a backup holds and how it is checked on the way back in (S7). Pure:
 * the encryption around it lives in `src/data/backupFile.ts`, the database
 * writes in `src/data/restore.ts`.
 *
 * A backup is the domain model, not database rows — people, dates, questions
 * and settings as the app sees them — so it survives schema migrations: an
 * older backup restores into a newer app. A newer backup than this app
 * understands is refused rather than half-read.
 */
import type { Answers, DateLog, Person, Question, Settings, StatusId } from './model';

/** Shortest password a backup can be made with. */
export const MIN_BACKUP_PASSWORD = 8;

/** Bump when the shape of `BackupContents` changes in a way older apps can't read. */
export const BACKUP_CONTENTS_VERSION = 1;

export type BackupContents = {
  app: 'orbit';
  version: number;
  createdAt: string;
  people: Person[];
  dates: DateLog[];
  questions: Question[];
  settings: Settings;
};

export type BackupErrorCode =
  /** Not an Orbit backup at all (wrong file picked). */
  | 'notBackup'
  /** Decryption failed: the password is wrong (or the file was altered). */
  | 'wrongPassword'
  /** Made by a newer Orbit — update the app first. */
  | 'tooNew'
  /** Decrypted, but the contents don't hold together. */
  | 'damaged';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    message: string = code
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

export function buildBackupContents(
  input: { people: readonly Person[]; dates: readonly DateLog[]; questions: readonly Question[]; settings: Settings },
  now: Date
): BackupContents {
  return {
    app: 'orbit',
    version: BACKUP_CONTENTS_VERSION,
    createdAt: now.toISOString(),
    people: [...input.people],
    dates: [...input.dates],
    questions: [...input.questions],
    settings: input.settings,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function damaged(what: string): never {
  throw new BackupError('damaged', `backup: ${what}`);
}

function parsePerson(v: unknown): Person {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.name) || !isStr(v.status)) damaged('person');
  return {
    id: v.id,
    name: v.name,
    source: isStr(v.source) ? v.source : null,
    status: v.status as StatusId,
    note: isStr(v.note) ? v.note : '',
    createdAt: isStr(v.createdAt) ? v.createdAt : new Date(0).toISOString(),
    updatedAt: isStr(v.updatedAt) ? v.updatedAt : new Date(0).toISOString(),
  };
}

function parseDate(v: unknown, personIds: ReadonlySet<string>): DateLog {
  if (
    !isObj(v) ||
    !isStr(v.id) ||
    !isStr(v.personId) ||
    !isStr(v.activity) ||
    !isStr(v.day) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v.day) ||
    typeof v.score !== 'number' ||
    !Number.isFinite(v.score) ||
    !isObj(v.answers)
  ) {
    damaged('date');
  }
  if (!personIds.has(v.personId)) damaged('date without its person');
  return {
    id: v.id,
    personId: v.personId,
    activity: v.activity,
    day: v.day,
    score: v.score,
    note: isStr(v.note) ? v.note : '',
    answers: v.answers as Answers,
    createdAt: isStr(v.createdAt) ? v.createdAt : `${v.day}T12:00:00.000Z`,
    updatedAt: isStr(v.updatedAt) ? v.updatedAt : `${v.day}T12:00:00.000Z`,
  };
}

/**
 * Checks decrypted backup JSON and returns it typed. Throws `BackupError`:
 * `notBackup` if it isn't one, `tooNew` if a later app wrote it, `damaged`
 * if records are missing fields or a date points at a person who isn't there.
 */
export function parseBackupContents(json: string): BackupContents {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError('damaged', 'backup: not JSON');
  }
  if (!isObj(raw) || raw.app !== 'orbit') throw new BackupError('notBackup');
  if (typeof raw.version !== 'number') damaged('version');
  if (raw.version > BACKUP_CONTENTS_VERSION) throw new BackupError('tooNew');
  if (!Array.isArray(raw.people) || !Array.isArray(raw.dates) || !Array.isArray(raw.questions) || !isObj(raw.settings)) {
    damaged('sections');
  }

  const people = raw.people.map(parsePerson);
  const ids = new Set(people.map((p) => p.id));
  if (ids.size !== people.length) damaged('duplicate person');
  const dates = raw.dates.map((d) => parseDate(d, ids));
  if (new Set(dates.map((d) => d.id)).size !== dates.length) damaged('duplicate date');

  const questions = raw.questions.filter(
    (q): q is Question => isObj(q) && isStr(q.id) && isStr(q.kind) && typeof q.enabled === 'boolean'
  );

  return {
    app: 'orbit',
    version: raw.version,
    createdAt: isStr(raw.createdAt) ? raw.createdAt : '',
    people,
    dates,
    questions,
    settings: raw.settings as Settings,
  };
}

/**
 * The settings after a restore. The journal's preferences come from the
 * backup; what belongs to *this device* stays: the passcode lives in this
 * device's secure storage (a backup never carries it), so lock and biometrics
 * keep their current state — restoring must never switch on a lock with no
 * passcode behind it, or switch off one the user set here. Reminders are
 * scheduled per device and need this device's permission. Hiding names stays
 * on if either side had it: a restore never makes the app less private.
 * Onboarding is per device too: restoring on a fresh install still leads
 * through its last step, where the lock for this phone is set up (U11).
 */
export function mergeRestoredSettings(current: Settings, restored: Partial<Settings>): Settings {
  const pick = <K extends keyof Settings>(key: K): Settings[K] => (restored[key] ?? current[key]) as Settings[K];
  return {
    ...current,
    userName: pick('userName'),
    goal: pick('goal'),
    resultStyle: pick('resultStyle'),
    verdictTone: pick('verdictTone'),
    language: pick('language'),
    privacy: {
      lock: current.privacy.lock,
      biometric: current.privacy.biometric,
      hideNames: current.privacy.hideNames || !!restored.privacy?.hideNames,
    },
    reminders: current.reminders,
    remindersOfferedAt: current.remindersOfferedAt,
    onboardedAt: current.onboardedAt,
    tourDoneAt: current.tourDoneAt ?? restored.tourDoneAt ?? null,
  };
}

/** What the confirmation shows before a restore replaces everything. */
export function backupSummary(contents: BackupContents): { people: number; dates: number; createdDay: string } {
  return { people: contents.people.length, dates: contents.dates.length, createdDay: contents.createdAt.slice(0, 10) };
}
