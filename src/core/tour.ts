/**
 * The guided tour: a fixed walk through the first date the user logs, as data.
 *
 * Pure on purpose — which screen each step lives on, which element it points
 * at, when the tour starts on its own, and where its card goes on screen are
 * all decided here, so they're unit-tested without a renderer. `src/ui/Tour.tsx`
 * measures the targets and draws the overlay; it decides nothing.
 */

/** Routes the tour visits. Kept to two so moving between them is a single push or back. */
export type TourRoute = '/' | '/log';

export type TourStep = {
  /** Also the i18n key: `tour.steps.<id>.title` / `.body`. */
  id: string;
  route: TourRoute;
  /**
   * The `TourTarget` to spotlight. Absent — or not on screen right now (Home's
   * progress cards don't exist before the first date) — and the step shows as a
   * centred card instead, so a missing element never blocks the tour.
   */
  target?: string;
};

export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'welcome', route: '/' },
  { id: 'logButton', route: '/', target: 'home.log' },
  { id: 'who', route: '/log', target: 'log.who' },
  { id: 'where', route: '/log', target: 'log.where' },
  { id: 'scales', route: '/log', target: 'log.scales' },
  { id: 'reveal', route: '/log', target: 'log.reveal' },
  { id: 'progress', route: '/', target: 'home.progress' },
  { id: 'nav', route: '/', target: 'nav.bar' },
  { id: 'settings', route: '/', target: 'home.settings' },
  { id: 'done', route: '/' },
];

/** The tour starts on its own once, right after onboarding, and never again unless replayed from Settings. */
export function shouldAutoStartTour(settings: { onboardedAt: string | null; tourDoneAt: string | null }): boolean {
  return settings.onboardedAt !== null && settings.tourDoneAt === null;
}

/** The step after `index`, or null when `index` is the last one. */
export function nextStepIndex(index: number, steps: readonly TourStep[] = TOUR_STEPS): number | null {
  return index + 1 < steps.length ? index + 1 : null;
}

/** The step before `index`, or null on the first one. */
export function prevStepIndex(index: number): number | null {
  return index > 0 ? index - 1 : null;
}

export type Rect = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Breathing room between the highlighted element and the spotlight's edge. */
export const SPOTLIGHT_PAD = 6;

/** The highlighted element plus padding, clamped to the window. */
export function spotlightRect(target: Rect, window: Size, pad = SPOTLIGHT_PAD): Rect {
  const x = Math.max(0, target.x - pad);
  const y = Math.max(0, target.y - pad);
  const right = Math.min(window.width, target.x + target.width + pad);
  const bottom = Math.min(window.height, target.y + target.height + pad);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

export type CardPlacement = { placement: 'below' | 'above' | 'center'; top: number };

/**
 * Where the explanation card goes: under the spotlight if it fits, else above
 * it, else centred. A tall target (a whole card of questions) can leave room
 * on neither side — centring then overlaps it, which beats running off screen.
 * `safeTop`/`safeBottom` keep the card clear of the notch and the home bar.
 */
export function placeCard(
  spot: Rect | null,
  window: Size,
  cardHeight: number,
  opts: { gap?: number; safeTop?: number; safeBottom?: number } = {}
): CardPlacement {
  const gap = opts.gap ?? 14;
  const safeTop = opts.safeTop ?? 0;
  const safeBottom = opts.safeBottom ?? 0;
  const centered = { placement: 'center' as const, top: Math.max(safeTop, (window.height - cardHeight) / 2) };
  if (!spot) return centered;

  const below = spot.y + spot.height + gap;
  if (below + cardHeight <= window.height - safeBottom) return { placement: 'below', top: below };

  const above = spot.y - gap - cardHeight;
  if (above >= safeTop) return { placement: 'above', top: above };

  return centered;
}

/**
 * Whether a target sits too close to an edge to read comfortably and should be
 * scrolled toward the upper third first. Only matters inside scrolling screens.
 */
/**
 * Where a target that needs scrolling should end up (its top, in window
 * coordinates): high enough that the explanation card still fits under it,
 * but never above `minTop` — and no lower than the upper fifth for short ones.
 */
export function scrollTargetTop(target: Rect, window: Size, cardHeight: number, minTop = 70): number {
  return Math.max(minTop, Math.min(window.height * 0.22, window.height - target.height - cardHeight - 40));
}

export function needsScroll(target: Rect, window: Size, margin = 80): boolean {
  return target.y < margin || target.y + Math.min(target.height, window.height / 2) > window.height - margin * 2;
}
