import { BackupError, buildBackupContents } from '../../core/backup';
import { DEFAULT_SETTINGS } from '../../core/model';
import { checkBackupFile, openBackup, sealBackup } from '../backupFile';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(require('node:crypto').randomBytes(n)),
}));

// Small scrypt cost so the suite stays fast; the format stores the parameters anyway.
const FAST = { kdf: { N: 2 ** 10, r: 8, p: 1 } };

const contents = buildBackupContents(
  {
    people: [{ id: 'p1', name: 'Maya 🍷', source: null, status: 'talking', note: 'Ок 👍🏽', createdAt: 'a', updatedAt: 'b' }],
    dates: [],
    questions: [],
    settings: DEFAULT_SETTINGS,
  },
  new Date('2026-12-17T09:00:00Z')
);

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof BackupError) return e.code;
    throw e;
  }
  return 'no error';
}

describe('backup file (S7)', () => {
  test('opens with the right password, emoji and all', async () => {
    const file = await sealBackup(contents, 'correct horse', FAST);
    expect(await openBackup(file, 'correct horse')).toEqual(contents);
  });

  test('nothing readable is left in the file', async () => {
    const file = await sealBackup(contents, 'correct horse', FAST);
    expect(file).not.toMatch(/Maya|talking|p1/);
  });

  test('the same journal never encrypts to the same file twice', async () => {
    expect(await sealBackup(contents, 'pw123456', FAST)).not.toBe(await sealBackup(contents, 'pw123456', FAST));
  });

  test('a wrong password is told apart from a broken file', async () => {
    const file = await sealBackup(contents, 'correct horse', FAST);
    expect(await code(openBackup(file, 'wrong horse'))).toBe('wrongPassword');
  });

  test('a changed byte in the data or the header fails the check', async () => {
    const file = JSON.parse(await sealBackup(contents, 'correct horse', FAST));
    const flipped = { ...file, data: (file.data[0] === '0' ? '1' : '0') + file.data.slice(1) };
    expect(await code(openBackup(JSON.stringify(flipped), 'correct horse'))).toBe('wrongPassword');
    const otherNonce = { ...file, cipher: { ...file.cipher, nonce: '00'.repeat(12) } };
    expect(await code(openBackup(JSON.stringify(otherNonce), 'correct horse'))).toBe('wrongPassword');
  });

  test('the wrong file is caught before asking for a password', () => {
    expect(() => checkBackupFile('{"exportedAt":"2026-12-01","people":[]}')).toThrow(BackupError);
    expect(() => checkBackupFile('not json')).toThrow(BackupError);
  });

  test('a newer format, or parameters that would hang the phone, are refused', async () => {
    const file = JSON.parse(await sealBackup(contents, 'pw123456', FAST));
    expect(await code(openBackup(JSON.stringify({ ...file, envelope: 2 }), 'pw123456'))).toBe('tooNew');
    expect(await code(openBackup(JSON.stringify({ ...file, kdf: { ...file.kdf, N: 2 ** 24 } }), 'pw123456'))).toBe('damaged');
  });
});
