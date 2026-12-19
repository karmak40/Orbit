import {
  attemptPasscode,
  clearPasscode,
  passcodeLockoutRemaining,
  resetPasscodeAttempts,
  setPasscode,
} from '../passcode';

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED: 'WHEN_UNLOCKED',
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  digestStringAsync: jest.fn(async (_alg: string, s: string) => `h(${s})`),
}));

const T0 = 1_800_000_000_000;

async function wrong(times: number, now = T0) {
  let last;
  for (let i = 0; i < times; i++) last = await attemptPasscode('0000', now);
  return last;
}

describe('attemptPasscode', () => {
  beforeEach(async () => {
    mockStore.clear();
    await setPasscode('1234');
  });

  test('right code unlocks', async () => {
    await expect(attemptPasscode('1234', T0)).resolves.toEqual({ status: 'ok' });
  });

  test('counts down the free attempts', async () => {
    expect(await wrong(3)).toEqual({ status: 'wrong', waitMs: 0, attemptsBeforeWait: 2 });
  });

  test('the 5th wrong code starts a 30 s wait', async () => {
    expect(await wrong(5)).toMatchObject({ status: 'wrong', waitMs: 30_000 });
  });

  test('during a wait even the right code is not checked', async () => {
    await wrong(5);
    await expect(attemptPasscode('1234', T0 + 10_000)).resolves.toEqual({ status: 'locked', waitMs: 20_000 });
    await expect(attemptPasscode('1234', T0 + 30_000)).resolves.toEqual({ status: 'ok' });
  });

  test('the wait survives a restart — it lives in the keystore, not in memory', async () => {
    await wrong(5);
    // A fresh read from storage is all a relaunched app has to go on.
    await expect(passcodeLockoutRemaining(T0 + 1_000)).resolves.toBe(29_000);
  });

  test('a correct code clears the count', async () => {
    await wrong(4);
    await attemptPasscode('1234', T0);
    expect(await wrong(1)).toMatchObject({ attemptsBeforeWait: 4 });
  });

  test('Face ID (resetPasscodeAttempts) clears a running wait', async () => {
    await wrong(5);
    await resetPasscodeAttempts();
    await expect(passcodeLockoutRemaining(T0)).resolves.toBe(0);
  });

  test('setting a new passcode or turning the lock off clears the count', async () => {
    await wrong(5);
    await setPasscode('5678');
    await expect(passcodeLockoutRemaining(T0)).resolves.toBe(0);
    await wrong(5);
    await clearPasscode();
    await expect(passcodeLockoutRemaining(T0)).resolves.toBe(0);
  });

  test('corrupt counter data falls back to a clean slate instead of crashing', async () => {
    mockStore.set('orbit.passcode.attempts.v1', '{not json');
    await expect(attemptPasscode('1234', T0)).resolves.toEqual({ status: 'ok' });
  });
});
