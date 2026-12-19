/**
 * Puts a backup's contents into the database, replacing everything (S7).
 *
 * Replace, not merge: a backup is "my journal as it was", and merging two
 * journals would need rules for the same person edited on both sides that
 * nobody asked for. The UI says so before it happens. One transaction — if
 * anything fails halfway, the journal on this device is left as it was.
 */
import { type BackupContents, mergeRestoredSettings } from '../core/backup';
import { createDateLog, listAllDates } from './datesRepo';
import { getDb } from './db';
import { createPerson, listPersons } from './personsRepo';
import { listQuestions, setQuestionEnabled, upsertQuestion } from './questionsRepo';
import { getSettings, updateSettings } from './settingsRepo';

let running: Promise<void> | null = null;

/**
 * Replaces the journal with a backup. Only one at a time: two transactions on
 * the one connection would roll back each other's work halfway (S7).
 */
export function replaceAllWithBackup(contents: BackupContents): Promise<void> {
  if (running) return Promise.reject(new Error('restore already running'));
  running = replace(contents).finally(() => {
    running = null;
  });
  return running;
}

async function replace(contents: BackupContents): Promise<void> {
  const db = await getDb();
  const current = await getSettings();
  const known = new Set((await listQuestions()).map((q) => q.id));

  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM dates; DELETE FROM persons;');
    for (const p of contents.people) {
      await createPerson(p);
    }
    for (const d of contents.dates) {
      await createDateLog(d);
    }
    for (const q of contents.questions) {
      // Built-in questions' wording comes from this app version; only the
      // user's choice (on/off) is theirs to restore. Anything else is a
      // question the user wrote and comes back whole.
      if (known.has(q.id)) await setQuestionEnabled(q.id, q.enabled);
      else await upsertQuestion(q);
    }
    await updateSettings(mergeRestoredSettings(current, contents.settings));

    // Read everything back — decrypted, integrity-checked — before
    // committing. If any of it can't be read, this throws, the transaction
    // rolls back and the journal on this device is exactly what it was. A
    // restore must never leave a journal behind that won't open.
    const [people, dates] = await Promise.all([listPersons(), listAllDates()]);
    if (people.length !== contents.people.length || dates.length !== contents.dates.length) {
      throw new Error('restore: read-back count mismatch');
    }
  });
}
