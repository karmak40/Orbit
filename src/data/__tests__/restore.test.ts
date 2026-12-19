import { buildBackupContents } from '../../core/backup';
import { DEFAULT_SETTINGS, type Question } from '../../core/model';

const calls: string[] = [];
const mockDb = {
  withTransactionAsync: async (fn: () => Promise<void>) => {
    calls.push('BEGIN');
    try {
      await fn();
      calls.push('COMMIT');
    } catch (e) {
      calls.push('ROLLBACK');
      throw e;
    }
  },
  execAsync: async (sql: string) => void calls.push(sql),
};

jest.mock('../db', () => ({ getDb: async () => mockDb }));
let mockReadBack: () => Promise<unknown[]> = async () => [{}];
jest.mock('../personsRepo', () => ({
  createPerson: async (p: { id: string }) => void calls.push(`person ${p.id}`),
  listPersons: () => mockReadBack(),
}));
jest.mock('../datesRepo', () => ({
  createDateLog: async (d: { id: string }) => void calls.push(`date ${d.id}`),
  listAllDates: async () => [{}],
}));
jest.mock('../questionsRepo', () => ({
  listQuestions: async () => [{ id: 'chemistry' }],
  setQuestionEnabled: async (id: string, on: boolean) => void calls.push(`enable ${id} ${on}`),
  upsertQuestion: async (q: { id: string }) => void calls.push(`upsert ${q.id}`),
}));
jest.mock('../settingsRepo', () => ({
  getSettings: async () => require('../../core/model').DEFAULT_SETTINGS,
  updateSettings: async () => void calls.push('settings'),
}));

import { replaceAllWithBackup } from '../restore';

function sample() {
  return buildBackupContents(
    {
      people: [{ id: 'p1', name: 'A', source: null, status: 'talking', note: '', createdAt: 'x', updatedAt: 'x' }],
      dates: [
        { id: 'd1', personId: 'p1', activity: 'Drinks', day: '2026-12-01', score: 70, note: '', answers: {}, createdAt: 'x', updatedAt: 'x' },
      ],
      questions: [
        { id: 'chemistry', kind: 'scale5', enabled: false } as Question,
        { id: 'custom-1', kind: 'scale5', enabled: true } as Question,
      ],
      settings: DEFAULT_SETTINGS,
    },
    new Date()
  );
}

beforeEach(() => {
  calls.length = 0;
  mockReadBack = async () => [{}];
});

test('a restore replaces everything in one transaction, people before their dates (S7)', async () => {
  await replaceAllWithBackup(sample());
  expect(calls).toEqual([
    'BEGIN',
    'DELETE FROM dates; DELETE FROM persons;',
    'person p1',
    'date d1',
    // A built-in question only gets its on/off back; its wording is this app's.
    'enable chemistry false',
    'upsert custom-1',
    'settings',
    'COMMIT',
  ]);
});

test('if what was written cannot be read back, nothing is committed', async () => {
  mockReadBack = async () => {
    throw new Error('encrypted field: integrity check failed');
  };
  await expect(replaceAllWithBackup(sample())).rejects.toThrow('integrity');
  expect(calls.at(-1)).toBe('ROLLBACK');
  expect(calls).not.toContain('COMMIT');
});

test('a second restore cannot start while one is running', async () => {
  const first = replaceAllWithBackup(sample());
  await expect(replaceAllWithBackup(sample())).rejects.toThrow('already running');
  await first;
  expect(calls.filter((c) => c === 'BEGIN')).toHaveLength(1);
  // …and once it's done, the next one may run.
  await expect(replaceAllWithBackup(sample())).resolves.toBeUndefined();
});
