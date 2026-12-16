/**
 * How many wrong passcodes the lock screen tolerates, and how long it makes
 * the user wait after that. A 4-digit code has only 10 000 combinations; with
 * no limit, someone holding the phone can try them all in an afternoon.
 *
 * The first few mistakes are free — fat fingers happen. After that each
 * further miss doubles-ish the wait, up to an hour. Persisted by
 * `src/platform/passcode.ts` so restarting the app doesn't reset it.
 *
 * Pure: time comes in as an argument.
 */

export type PinThrottleState = {
  /** Wrong codes since the last correct one. */
  failures: number;
  /** Epoch ms until which no code is checked, or 0. */
  lockedUntil: number;
};

export const INITIAL_THROTTLE: PinThrottleState = { failures: 0, lockedUntil: 0 };

/** Mistakes allowed before the first wait. */
export const FREE_ATTEMPTS = 5;

const MINUTE = 60_000;
/** Wait after the 5th, 6th, 7th, 8th, and 9th-and-later wrong code. */
const STEPS_MS = [30_000, MINUTE, 5 * MINUTE, 15 * MINUTE, 60 * MINUTE];

/** The wait imposed right after the `failures`-th wrong code. */
export function lockoutAfter(failures: number): number {
  if (failures < FREE_ATTEMPTS) return 0;
  return STEPS_MS[Math.min(failures - FREE_ATTEMPTS, STEPS_MS.length - 1)];
}

/** State after one more wrong code at `now`. */
export function recordFailure(state: PinThrottleState, now: number): PinThrottleState {
  const failures = state.failures + 1;
  const wait = lockoutAfter(failures);
  return { failures, lockedUntil: wait ? now + wait : 0 };
}

/**
 * Milliseconds left before another code may be tried, 0 if one may be tried now.
 *
 * Capped at the wait the current failure count earns, so a clock moved
 * backwards (time zone travel, a manual change) can't lock the owner out for
 * longer than intended. Moving the clock forward does end a wait early — an
 * app has no tamper-proof clock — but someone who can do that already has the
 * phone unlocked, and each wait still costs them a settings round-trip.
 */
export function remainingLockout(state: PinThrottleState, now: number): number {
  if (!state.lockedUntil) return 0;
  const left = state.lockedUntil - now;
  if (left <= 0) return 0;
  return Math.min(left, lockoutAfter(state.failures));
}

/** "0:45", "4:59", "59:59" — for the countdown on the lock screen. */
export function formatWait(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
