/**
 * Storage and verification for the app's own 4-digit passcode — the fallback
 * that gates `Lock` when Face ID is off, unavailable, or fails. Only a salted
 * hash is ever persisted (in the platform keystore via `expo-secure-store`,
 * same as `secureKey.ts`), never the raw digits.
 *
 * `expo-secure-store`'s web build is a literal empty stub (every method is
 * `undefined`) — calling it directly throws. Same web-only fallback as
 * `secureKey.ts`: `localStorage`, clearly insecure, dev/validation target only.
 */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import {
  FREE_ATTEMPTS,
  INITIAL_THROTTLE,
  recordFailure,
  remainingLockout,
  type PinThrottleState,
} from '../core/pinThrottle';

const PASSCODE_KEY = 'orbit.passcode.v1';
/** Wrong-attempt counter — in the keystore next to the hash, so a restart or cleared cache can't reset it. */
const ATTEMPTS_KEY = 'orbit.passcode.attempts.v1';
/** Not a secret by itself — just keeps the stored hash from being a bare, lookup-table-friendly SHA-256(pin). */
const PEPPER = 'orbit.passcode.pepper.v1';

async function hashPin(pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${PEPPER}:${pin}`);
}

async function readStored(key = PASSCODE_KEY): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function writeStored(value: string, key = PASSCODE_KEY): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // localStorage unavailable (e.g. private mode) — passcode won't persist across reloads.
    }
    return;
  }
  await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED });
}

async function removeStored(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

async function readThrottle(): Promise<PinThrottleState> {
  try {
    const raw = await readStored(ATTEMPTS_KEY);
    if (!raw) return INITIAL_THROTTLE;
    const s = JSON.parse(raw) as Partial<PinThrottleState>;
    return {
      failures: Number.isFinite(s.failures) ? Number(s.failures) : 0,
      lockedUntil: Number.isFinite(s.lockedUntil) ? Number(s.lockedUntil) : 0,
    };
  } catch {
    return INITIAL_THROTTLE;
  }
}

/** Milliseconds until the lock screen will check another code; 0 if it will now. */
export async function passcodeLockoutRemaining(now = Date.now()): Promise<number> {
  return remainingLockout(await readThrottle(), now);
}

export type PasscodeAttempt =
  | { status: 'ok' }
  | { status: 'wrong'; waitMs: number; attemptsBeforeWait: number }
  | { status: 'locked'; waitMs: number };

/**
 * The lock screen's only way to check a code. While a wait is running the
 * code isn't even compared — the limit holds no matter how attempts arrive.
 * A correct code clears the counter; a wrong one advances it.
 */
export async function attemptPasscode(pin: string, now = Date.now()): Promise<PasscodeAttempt> {
  const state = await readThrottle();
  const waiting = remainingLockout(state, now);
  if (waiting > 0) return { status: 'locked', waitMs: waiting };

  if (await verifyPasscode(pin)) {
    await resetPasscodeAttempts();
    return { status: 'ok' };
  }
  const next = recordFailure(state, now);
  await writeStored(JSON.stringify(next), ATTEMPTS_KEY);
  return {
    status: 'wrong',
    waitMs: remainingLockout(next, now),
    attemptsBeforeWait: Math.max(0, FREE_ATTEMPTS - next.failures),
  };
}

/** After any proof it's the owner — a correct code, Face ID — or a new passcode. */
export async function resetPasscodeAttempts(): Promise<void> {
  await removeStored(ATTEMPTS_KEY);
}

export async function hasPasscode(): Promise<boolean> {
  return (await readStored()) != null;
}

export async function setPasscode(pin: string): Promise<void> {
  await writeStored(await hashPin(pin));
  await resetPasscodeAttempts();
}

/** Compares without counting — internal; the lock screen goes through `attemptPasscode`. */
async function verifyPasscode(pin: string): Promise<boolean> {
  const stored = await readStored();
  if (!stored) return false;
  return (await hashPin(pin)) === stored;
}

export async function clearPasscode(): Promise<void> {
  await removeStored(PASSCODE_KEY);
  await resetPasscodeAttempts();
}
