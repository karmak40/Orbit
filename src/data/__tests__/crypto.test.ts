import * as Crypto from 'expo-crypto';

import { CorruptDataError, decryptField, encryptField } from '../crypto';

let mockMaster = 'a'.repeat(64);

jest.mock('../../platform/secureKey', () => ({ getDataKey: jest.fn(async () => mockMaster) }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: jest.fn(async (_alg: string, s: string) => require('node:crypto').createHash('sha256').update(s).digest('hex')),
  getRandomBytes: (n: number) => new Uint8Array(require('node:crypto').randomBytes(n)),
}));

const digest = Crypto.digestStringAsync as jest.Mock;

beforeEach(() => digest.mockClear());

describe('field encryption', () => {
  test('round-trips text, including non-Latin names', async () => {
    for (const s of ['Maya', 'Олена', 'Talked until they closed. 😊']) {
      expect(await decryptField(await encryptField(s))).toBe(s);
    }
  });

  test('a changed byte is caught, not decrypted into garbage', async () => {
    const payload = await encryptField('secret');
    const [v, iv, cipher, tag] = payload.split(':');
    const flipped = (cipher[0] === '0' ? '1' : '0') + cipher.slice(1);
    await expect(decryptField([v, iv, flipped, tag].join(':'))).rejects.toBeInstanceOf(CorruptDataError);
  });

  test('subkeys are derived once per key, not per field (P1)', async () => {
    mockMaster = 'b'.repeat(64); // a fresh key: the next call derives
    const payloads = await Promise.all(Array.from({ length: 50 }, (_, i) => encryptField(`note ${i}`)));
    await Promise.all(payloads.map(decryptField));
    // 100 fields: one integrity tag each, plus the two subkeys once — was 3 per field.
    expect(digest).toHaveBeenCalledTimes(100 + 2);
  });

  test('a new master key (after a reset) gets its own subkeys', async () => {
    mockMaster = 'c'.repeat(64);
    const p = await encryptField('x');
    mockMaster = 'd'.repeat(64);
    await expect(decryptField(p)).rejects.toBeInstanceOf(CorruptDataError);
  });
});

describe('emoji in notes', () => {
  test('survive a save and reload — they used to come back as garbage', async () => {
    for (const s of ['😊', 'Great night 🍷🔥', 'Ок 👍🏽 дякую', '👨‍👩‍👧']) {
      expect(await decryptField(await encryptField(s))).toBe(s);
    }
  });
});
