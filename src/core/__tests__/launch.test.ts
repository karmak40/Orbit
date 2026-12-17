import { splashRemainingMs } from '../launch';

describe('splash hold (P2)', () => {
  test('first launch keeps the full 2.1 s animation', () => {
    expect(splashRemainingMs(false, 0, 300)).toBe(1800);
  });

  test('afterwards it only covers loading, with a 600 ms floor', () => {
    expect(splashRemainingMs(true, 0, 200)).toBe(400);
    expect(splashRemainingMs(true, 0, 900)).toBe(0);
  });
});
