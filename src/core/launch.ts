/**
 * How long the animated splash stays up at minimum (P2). The first launch
 * gets the design's full beat (design/Dating Tracker.dc.html:37-53); after
 * that it only covers loading, with a short floor so it never just flashes.
 * "Log it on the walk home" shouldn't start with two seconds of waiting.
 */
export const FIRST_RUN_SPLASH_MS = 2100;
export const RETURNING_SPLASH_MS = 600;

export function splashHoldMs(onboarded: boolean): number {
  return onboarded ? RETURNING_SPLASH_MS : FIRST_RUN_SPLASH_MS;
}

/** Time still to wait, given when the splash appeared. */
export function splashRemainingMs(onboarded: boolean, shownAt: number, now: number): number {
  return Math.max(0, splashHoldMs(onboarded) - (now - shownAt));
}
