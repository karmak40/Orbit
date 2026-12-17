/**
 * App-wide data provider: owns the repository-backed state and exposes read
 * models + actions to every screen via `useOrbitData()`.
 *
 * Data volume is tiny (docs/01-analysis.md §4), so this reloads full arrays
 * from SQLite after each write rather than patching state incrementally —
 * simpler, and provably consistent with what's on disk.
 */
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  badgeStats,
  earnedBadgeIds,
  levelFor,
  newlyEarned,
  streakWeeks,
  totalXp,
  weeklyIntensity,
  xpForScore,
  type BadgeDef,
} from '../core/progress';
import { canReveal, computeScore } from '../core/scoring';
import { datesWithPerson, historyByMonth, peopleWithStats } from '../core/selectors';
import {
  BUILT_IN_QUESTIONS,
  DEFAULT_SETTINGS,
  QUESTION_IDS,
  type Answers,
  type DateLog,
  type DateLogWithPerson,
  type GoalId,
  type Person,
  type PersonWithStats,
  type Question,
  type Settings,
  type StatusId,
} from '../core/model';
import { isDemoPersonId, SEED_DATES, SEED_PEOPLE, seedScore, withoutDemo } from '../core/seed';
import { type BackupContents, buildBackupContents } from '../core/backup';
import { shouldNudgeToLog, toDay } from '../core/progress';
import {
  createDateLog,
  createPerson,
  deleteDateLog,
  deletePerson,
  getSettings,
  listAllDates,
  listPersons,
  listQuestions,
  resetDatabase,
  seedQuestionsIfEmpty,
  setQuestionEnabled,
  updateDateLog,
  updatePerson,
  updateSettings as updateSettingsRepo,
} from './index';
import { CorruptDataError } from './crypto';
import { replaceAllWithBackup } from './restore';

/**
 * Deliberately not `Crypto.randomUUID()` — on web that delegates to the
 * browser's `crypto.randomUUID()`, which throws outside a secure context
 * (https, or exactly `localhost`). Testing over a LAN IP (`http://192.168.x.x`,
 * a normal way to preview an Expo web build on a phone) is exactly such a
 * context, and the throw happens inside `addPerson`/`saveDateLog` with no
 * visible error — saving a new person or date silently does nothing.
 * `getRandomBytes` is the older, ungated WebCrypto primitive; hand-assembling
 * a v4-shaped id from it works in every context on every platform. It only
 * needs to be unique, not a spec-perfect UUID.
 */
function newId(): string {
  const bytes = Crypto.getRandomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** "Today" as a local calendar day — every date belongs to a day, never a timestamp. */
export function today(): string {
  return toDay(new Date());
}

export type LogDraft = {
  personId: string | null;
  activity: string | null;
  answers: Answers;
};

function freshLogDraft(): LogDraft {
  return {
    personId: null,
    activity: null,
    answers: Object.fromEntries(BUILT_IN_QUESTIONS.map((q) => [q.id, defaultAnswerFor(q)])),
  };
}

function defaultAnswerFor(q: Question): Answers[string] {
  switch (q.kind) {
    case 'scale5':
      return { kind: 'scale5', value: 0 };
    case 'moodShift':
      return { kind: 'moodShift', before: 0, after: 0 };
    case 'choice':
      return { kind: 'choice', value: null };
    case 'flagPair':
      return { kind: 'flagPair', green: [], red: [] };
    case 'chips':
      return { kind: 'chips', selected: [] };
  }
}

export type NewestBadge = { badge: BadgeDef; date: DateLog } | null;

export type OrbitData = {
  ready: boolean;
  people: PersonWithStats[];
  dates: DateLogWithPerson[];
  questions: Question[];
  settings: Settings;
  hasData: boolean;
  nudgeVisible: boolean;
  history: { month: string; items: DateLogWithPerson[] }[];
  level: ReturnType<typeof levelFor>;
  xp: number;
  streakWeeks: number;
  weeklyIntensity: number[];
  earnedBadgeIds: string[];

  dismissNudge: () => void;

  addPerson: (input: { name: string; source: string | null; status: StatusId }) => Promise<Person>;
  editPerson: (
    id: string,
    patch: { name?: string; source?: string | null; status?: StatusId; note?: string }
  ) => Promise<void>;
  removePerson: (id: string) => Promise<void>;

  scoreDraft: (draft: LogDraft, goal: GoalId) => number;
  canRevealDraft: (draft: LogDraft) => boolean;
  /** What saving this draft *would* do, without writing anything — powers the Result preview. */
  previewProgress: (draft: LogDraft, day?: string) => { score: number; xp: number; streakWeeks: number; newBadges: BadgeDef[] };
  saveDateLog: (
    draft: LogDraft,
    opts: { note: string; day?: string; editingId?: string }
  ) => Promise<{ log: DateLog; newBadges: BadgeDef[] }>;
  removeDateLog: (id: string) => Promise<void>;

  setQuestionEnabled: (id: string, enabled: boolean) => Promise<void>;
  saveSettings: (patch: Partial<Settings>) => Promise<void>;

  /**
   * Sample people/dates are in the journal (see `isDemoPersonId`). They're
   * only ever added to an empty journal, are removed by `clearDemo`, and are
   * cleared automatically the moment the user saves their first real date.
   */
  demoActive: boolean;
  /** Adds the sample data — a no-op unless the journal has no dates and no sample data yet. */
  fillDemo: () => Promise<void>;
  /** Removes sample people and every date logged with them; the user's own entries are untouched. */
  clearDemo: () => Promise<void>;
  resetToEmpty: () => Promise<void>;

  /** The journal as a backup holds it (S7): raw names, no sample data. */
  backupContents: () => BackupContents;
  /** Replaces everything on this device with a backup's contents (see src/data/restore.ts). */
  restoreBackup: (contents: BackupContents) => Promise<void>;

  /**
   * Set if the initial load couldn't decrypt something on disk — the
   * encryption key (`secureKey.ts`) and the SQLite file have gone out of
   * sync, e.g. a key regenerated without the matching data, or vice versa.
   * There's nothing to repair (that's what the tamper check is for), only
   * `recoverFromCorruption` to wipe and start over. Checked before `ready` in
   * `app/_layout.tsx` — without this, the failure was an uncaught exception
   * during the first render, permanently blocking the app with no in-app way
   * out (only clearing app storage from the OS, which most people won't find).
   */
  corrupted: boolean;
  recoverFromCorruption: () => Promise<void>;

  /**
   * Set if the initial load failed for any reason *other* than unreadable
   * data — a busy or locked database, a full disk, a migration bug. None of
   * those mean the journal is gone, so the only offer is to try again
   * (`retryLoad`); wiping is reserved for `corrupted`.
   */
  loadError: Error | null;
  retryLoad: () => Promise<void>;

  freshLogDraft: () => LogDraft;
};

const Ctx = createContext<OrbitData | null>(null);

export function OrbitDataProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [corrupted, setCorrupted] = useState(false);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [peopleRaw, setPeopleRaw] = useState<Person[]>([]);
  const [datesRaw, setDatesRaw] = useState<DateLog[]>([]);
  const [questions, setQuestions] = useState<Question[]>(BUILT_IN_QUESTIONS as Question[]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);

  const reload = useCallback(async () => {
    const [p, d, q, s] = await Promise.all([listPersons(), listAllDates(), listQuestions(), getSettings()]);
    setPeopleRaw(p);
    setDatesRaw(d);
    setQuestions(q);
    setSettings(s);
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      await seedQuestionsIfEmpty();
      await reload();
    } catch (e) {
      if (e instanceof CorruptDataError) setCorrupted(true);
      else setLoadError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setReady(true);
    }
  }, [reload]);

  useEffect(() => {
    load();
  }, [load]);

  const recoverFromCorruption: OrbitData['recoverFromCorruption'] = useCallback(async () => {
    await resetDatabase();
    await seedQuestionsIfEmpty();
    setNudgeDismissed(false);
    await reload();
    setCorrupted(false);
  }, [reload]);

  // Names are masked here, once, so every list/row/notification gets the
  // privacy setting for free; only the profile screen reads the raw `name`.
  const hideNames = settings.privacy.hideNames;
  const people = useMemo(() => peopleWithStats(peopleRaw, datesRaw, hideNames), [peopleRaw, datesRaw, hideNames]);
  const dates = useMemo(() => datesWithPerson(datesRaw, peopleRaw, hideNames), [datesRaw, peopleRaw, hideNames]);
  const history = useMemo(() => historyByMonth(dates), [dates]);
  const hasData = datesRaw.length > 0;

  const stats = useMemo(() => badgeStats(peopleRaw, datesRaw, today()), [peopleRaw, datesRaw]);
  const xp = useMemo(() => totalXp(datesRaw), [datesRaw]);
  const level = useMemo(() => levelFor(xp), [xp]);
  const streak = useMemo(
    () =>
      streakWeeks(
        datesRaw.map((d) => d.day),
        today()
      ),
    [datesRaw]
  );
  const intensity = useMemo(
    () =>
      weeklyIntensity(
        datesRaw.map((d) => d.day),
        today()
      ),
    [datesRaw]
  );
  const earned = useMemo(() => earnedBadgeIds(stats), [stats]);
  const demoActive = useMemo(() => peopleRaw.some((p) => isDemoPersonId(p.id)), [peopleRaw]);

  /**
   * What a new date for `personId` is measured against. Normally the whole
   * journal; but the first real date logged while sample data is showing
   * clears that sample data on save, so its XP, streak and badges are computed
   * against the user's own entries only — otherwise the Result screen would
   * celebrate badges that vanish a second later.
   */
  const progressBase = useCallback(
    (personId: string | null) => {
      if (!demoActive || (personId !== null && isDemoPersonId(personId))) {
        return { people: peopleRaw, dates: datesRaw, stats, earned, clearsDemo: false };
      }
      const real = withoutDemo(peopleRaw, datesRaw);
      const realStats = badgeStats(real.people, real.dates, today());
      return { ...real, stats: realStats, earned: earnedBadgeIds(realStats), clearsDemo: true };
    },
    [demoActive, peopleRaw, datesRaw, stats, earned]
  );

  const addPerson: OrbitData['addPerson'] = useCallback(
    async (input) => {
      const person = await createPerson({ id: newId(), ...input });
      await reload();
      return person;
    },
    [reload]
  );

  const editPerson: OrbitData['editPerson'] = useCallback(
    async (id, patch) => {
      await updatePerson(id, patch);
      await reload();
    },
    [reload]
  );

  const removePerson: OrbitData['removePerson'] = useCallback(
    async (id) => {
      await deletePerson(id);
      await reload();
    },
    [reload]
  );

  const scoreDraft: OrbitData['scoreDraft'] = useCallback(
    (draft, goal) => computeScore({ answers: draft.answers, questions, goal }),
    [questions]
  );

  const canRevealDraft: OrbitData['canRevealDraft'] = useCallback(
    (draft) => canReveal({ personId: draft.personId, answers: draft.answers, questions }),
    [questions]
  );

  const previewProgress: OrbitData['previewProgress'] = useCallback(
    (draft, day) => {
      const score = computeScore({ answers: draft.answers, questions, goal: settings.goal });
      const hypothetical: DateLog = {
        id: '__preview__',
        personId: draft.personId ?? '__none__',
        activity: draft.activity ?? '',
        day: day ?? today(),
        score,
        note: '',
        answers: draft.answers,
        createdAt: '',
        updatedAt: '',
      };
      const base = progressBase(draft.personId);
      const afterStats = badgeStats(base.people, [...base.dates, hypothetical], today());
      return {
        score,
        xp: xpForScore(score),
        streakWeeks: afterStats.streakWeeks,
        newBadges: newlyEarned(base.stats.dateCount === 0 ? [] : base.earned, afterStats),
      };
    },
    [questions, settings.goal, progressBase]
  );

  const saveDateLog: OrbitData['saveDateLog'] = useCallback(
    async (draft, opts) => {
      if (!draft.personId) throw new Error('saveDateLog: no person selected');
      const score = computeScore({ answers: draft.answers, questions, goal: settings.goal });
      const base = progressBase(draft.personId);
      const clearsDemo = !opts.editingId && base.clearsDemo;

      let log: DateLog;
      if (opts.editingId) {
        await updateDateLog(opts.editingId, {
          activity: draft.activity ?? '',
          day: opts.day ?? today(),
          score,
          note: opts.note,
          answers: draft.answers,
        });
        log = {
          id: opts.editingId,
          personId: draft.personId,
          activity: draft.activity ?? '',
          day: opts.day ?? today(),
          score,
          note: opts.note,
          answers: draft.answers,
          createdAt: '',
          updatedAt: '',
        };
      } else {
        log = await createDateLog({
          id: newId(),
          personId: draft.personId,
          activity: draft.activity ?? '',
          day: opts.day ?? today(),
          score,
          note: opts.note,
          answers: draft.answers,
        });
      }
      if (clearsDemo) await deleteDemoPeople(peopleRaw);
      await reload();

      const afterDates = opts.editingId ? base.dates : [...base.dates, log];
      const afterStats = badgeStats(base.people, afterDates, today());
      const newBadges = newlyEarned(base.stats.dateCount === 0 ? [] : base.earned, afterStats);
      return { log, newBadges };
    },
    [questions, settings.goal, progressBase, peopleRaw, reload]
  );

  const removeDateLog: OrbitData['removeDateLog'] = useCallback(
    async (id) => {
      await deleteDateLog(id);
      await reload();
    },
    [reload]
  );

  const setQEnabled: OrbitData['setQuestionEnabled'] = useCallback(
    async (id, enabled) => {
      await setQuestionEnabled(id, enabled);
      await reload();
    },
    [reload]
  );

  const saveSettings: OrbitData['saveSettings'] = useCallback(
    async (patch) => {
      const next = await updateSettingsRepo(patch);
      setSettings(next);
    },
    []
  );

  const fillDemo: OrbitData['fillDemo'] = useCallback(async () => {
    // Sample data is a preview of an empty journal, never something mixed into
    // a real one — and seed ids are fixed, so a second run would collide.
    if (datesRaw.length > 0 || demoActive) return;
    for (const p of SEED_PEOPLE) {
      await createPerson(p);
    }
    for (const d of SEED_DATES) {
      await createDateLog({ ...d, score: seedScore(d) });
    }
    setNudgeDismissed(false);
    await reload();
  }, [reload, datesRaw.length, demoActive]);

  const clearDemo: OrbitData['clearDemo'] = useCallback(async () => {
    await deleteDemoPeople(peopleRaw);
    setNudgeDismissed(false);
    await reload();
  }, [peopleRaw, reload]);

  const resetToEmpty: OrbitData['resetToEmpty'] = useCallback(async () => {
    await resetDatabase();
    await seedQuestionsIfEmpty();
    setNudgeDismissed(false);
    await reload();
  }, [reload]);

  const backupContents: OrbitData['backupContents'] = () => {
    const own = peopleRaw.filter((p) => !isDemoPersonId(p.id));
    const ownIds = new Set(own.map((p) => p.id));
    return buildBackupContents(
      { people: own, dates: datesRaw.filter((d) => ownIds.has(d.personId)), questions, settings },
      new Date()
    );
  };

  const restoreBackup: OrbitData['restoreBackup'] = useCallback(
    async (contents) => {
      await replaceAllWithBackup(contents);
      setNudgeDismissed(false);
      await reload();
    },
    [reload]
  );

  const value: OrbitData = {
    ready,
    corrupted,
    recoverFromCorruption,
    loadError,
    retryLoad: load,
    people,
    dates,
    questions,
    settings,
    hasData,
    nudgeVisible: hasData && !nudgeDismissed && shouldNudgeToLog(dates[0]?.day, new Date()),
    history,
    level,
    xp,
    streakWeeks: streak,
    weeklyIntensity: intensity,
    earnedBadgeIds: earned,
    dismissNudge: () => setNudgeDismissed(true),
    addPerson,
    editPerson,
    removePerson,
    scoreDraft,
    canRevealDraft,
    previewProgress,
    saveDateLog,
    removeDateLog,
    setQuestionEnabled: setQEnabled,
    saveSettings,
    demoActive,
    fillDemo,
    clearDemo,
    resetToEmpty,
    backupContents,
    restoreBackup,
    freshLogDraft,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Deleting a person cascades to their dates (`ON DELETE CASCADE`), so this removes all sample dates too. */
async function deleteDemoPeople(people: readonly Person[]): Promise<void> {
  for (const p of people) {
    if (isDemoPersonId(p.id)) await deletePerson(p.id);
  }
}

export function useOrbitData(): OrbitData {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useOrbitData must be used within OrbitDataProvider');
  return ctx;
}
