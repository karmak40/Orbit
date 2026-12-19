import {
  FREE_ATTEMPTS,
  formatWait,
  INITIAL_THROTTLE,
  lockoutAfter,
  recordFailure,
  remainingLockout,
  type PinThrottleState,
} from '../pinThrottle';

const T0 = 1_800_000_000_000;

function failTimes(n: number, now = T0): PinThrottleState {
  let s = INITIAL_THROTTLE;
  for (let i = 0; i < n; i++) s = recordFailure(s, now);
  return s;
}

describe('pin throttle', () => {
  test('the first few mistakes are free', () => {
    const s = failTimes(FREE_ATTEMPTS - 1);
    expect(remainingLockout(s, T0)).toBe(0);
  });

  test('the 5th wrong code imposes a 30 s wait', () => {
    const s = failTimes(FREE_ATTEMPTS);
    expect(remainingLockout(s, T0)).toBe(30_000);
    expect(remainingLockout(s, T0 + 29_999)).toBe(1);
    expect(remainingLockout(s, T0 + 30_000)).toBe(0);
  });

  test('waits grow and cap at an hour', () => {
    expect([5, 6, 7, 8, 9, 20].map(lockoutAfter)).toEqual([30_000, 60_000, 300_000, 900_000, 3_600_000, 3_600_000]);
  });

  test('trying all 10 000 codes would take most of a year', () => {
    let total = 0;
    for (let f = 1; f <= 10_000; f++) total += lockoutAfter(f);
    expect(total / 86_400_000).toBeGreaterThan(300);
  });

  test('a clock moved backwards never stretches the wait past what was earned', () => {
    const s = failTimes(FREE_ATTEMPTS);
    expect(remainingLockout(s, T0 - 10 * 86_400_000)).toBe(30_000);
  });

  test('a fresh state never waits', () => {
    expect(remainingLockout(INITIAL_THROTTLE, T0)).toBe(0);
  });

  test('formatWait', () => {
    expect(formatWait(30_000)).toBe('0:30');
    expect(formatWait(29_001)).toBe('0:30');
    expect(formatWait(299_000)).toBe('4:59');
    expect(formatWait(3_600_000)).toBe('60:00');
  });
});
