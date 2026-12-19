const mockStore = new Map<string, string>();
let mockRandomCalls = 0;

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED: 'WHEN_UNLOCKED',
  // A real keystore round-trip takes a while; let concurrent callers overlap.
  getItemAsync: jest.fn(async (k: string) => {
    await new Promise((r) => setTimeout(r, 5));
    return mockStore.get(k) ?? null;
  }),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    await new Promise((r) => setTimeout(r, 5));
    mockStore.set(k, v);
  }),
}));

jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(n).fill(++mockRandomCalls),
}));

beforeEach(() => {
  jest.resetModules();
  mockStore.clear();
});

const fresh = () => require('../secureKey') as typeof import('../secureKey');

test('concurrent first calls on a fresh install all get the same, single key (U11)', async () => {
  const { getDataKey } = fresh();
  const keys = await Promise.all([getDataKey(), getDataKey(), getDataKey()]);
  expect(new Set(keys).size).toBe(1);
  expect(mockStore.get('orbit.dek.v1')).toBe(keys[0]);
  const SecureStore = require('expo-secure-store');
  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
});

test('an existing key is used, never replaced', async () => {
  mockStore.set('orbit.dek.v1', 'ab'.repeat(32));
  const { getDataKey } = fresh();
  expect(await getDataKey()).toBe('ab'.repeat(32));
  expect(await getDataKey()).toBe('ab'.repeat(32));
});

test('a failed lookup is not cached: the next call tries again', async () => {
  const SecureStore = require('expo-secure-store');
  SecureStore.getItemAsync.mockImplementationOnce(async () => {
    throw new Error('keystore busy');
  });
  mockStore.set('orbit.dek.v1', 'cd'.repeat(32));
  const { getDataKey } = fresh();
  await expect(getDataKey()).rejects.toThrow('keystore busy');
  expect(await getDataKey()).toBe('cd'.repeat(32));
});
