import {
  needsScroll,
  nextStepIndex,
  placeCard,
  prevStepIndex,
  scrollTargetTop,
  shouldAutoStartTour,
  spotlightRect,
  TOUR_STEPS,
} from '../tour';

const WINDOW = { width: 390, height: 844 };

describe('tour steps', () => {
  test('ids are unique, so every step has its own copy', () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('the tour starts and ends on Home', () => {
    expect(TOUR_STEPS[0].route).toBe('/');
    expect(TOUR_STEPS[TOUR_STEPS.length - 1].route).toBe('/');
  });

  test('the log screen is visited in one stretch, so the tour opens and closes it exactly once', () => {
    const routeChanges = TOUR_STEPS.filter((s, i) => i > 0 && s.route !== TOUR_STEPS[i - 1].route);
    expect(routeChanges.map((s) => s.route)).toEqual(['/log', '/']);
  });

  test('next / previous stop at the ends', () => {
    expect(prevStepIndex(0)).toBeNull();
    expect(prevStepIndex(3)).toBe(2);
    expect(nextStepIndex(0)).toBe(1);
    expect(nextStepIndex(TOUR_STEPS.length - 1)).toBeNull();
  });
});

describe('shouldAutoStartTour', () => {
  test('starts once after onboarding', () => {
    expect(shouldAutoStartTour({ onboardedAt: '2026-12-15T10:00:00Z', tourDoneAt: null })).toBe(true);
  });
  test('never before onboarding', () => {
    expect(shouldAutoStartTour({ onboardedAt: null, tourDoneAt: null })).toBe(false);
  });
  test('never again once finished or skipped', () => {
    expect(shouldAutoStartTour({ onboardedAt: '2026-12-15T10:00:00Z', tourDoneAt: '2026-12-15T10:02:00Z' })).toBe(false);
  });
});

describe('spotlightRect', () => {
  test('pads the target', () => {
    expect(spotlightRect({ x: 20, y: 100, width: 350, height: 60 }, WINDOW, 6)).toEqual({
      x: 14,
      y: 94,
      width: 362,
      height: 72,
    });
  });
  test('never leaves the window', () => {
    const r = spotlightRect({ x: 0, y: 800, width: 390, height: 80 }, WINDOW, 6);
    expect(r.x).toBe(0);
    expect(r.x + r.width).toBe(WINDOW.width);
    expect(r.y + r.height).toBe(WINDOW.height);
  });
});

describe('placeCard', () => {
  test('no target: centred', () => {
    expect(placeCard(null, WINDOW, 200)).toEqual({ placement: 'center', top: 322 });
  });
  test('room below: below the spotlight', () => {
    expect(placeCard({ x: 0, y: 100, width: 390, height: 60 }, WINDOW, 200)).toEqual({ placement: 'below', top: 174 });
  });
  test('target near the bottom (the sticky Reveal button): above it', () => {
    const p = placeCard({ x: 0, y: 740, width: 390, height: 64 }, WINDOW, 200);
    expect(p.placement).toBe('above');
    expect(p.top + 200).toBeLessThanOrEqual(740);
  });
  test('a target taller than the space around it: centred rather than off screen', () => {
    expect(placeCard({ x: 0, y: 150, width: 390, height: 600 }, WINDOW, 220).placement).toBe('center');
  });
  test('respects the home-bar inset', () => {
    const p = placeCard({ x: 0, y: 500, width: 390, height: 60 }, WINDOW, 240, { safeBottom: 40 });
    expect(p.placement).toBe('above');
  });
});

describe('scrollTargetTop', () => {
  test('a short target goes to the upper fifth', () => {
    expect(scrollTargetTop({ x: 0, y: 900, width: 390, height: 80 }, WINDOW, 220)).toBeCloseTo(844 * 0.22);
  });
  test('a tall target goes higher, so the card still fits below it', () => {
    const top = scrollTargetTop({ x: 0, y: 900, width: 390, height: 450 }, WINDOW, 220);
    const spot = { x: 0, y: top, width: 390, height: 450 };
    expect(placeCard(spot, WINDOW, 220).placement).toBe('below');
  });
  test('never under the status bar', () => {
    expect(scrollTargetTop({ x: 0, y: 900, width: 390, height: 800 }, WINDOW, 220)).toBe(70);
  });
});

describe('needsScroll', () => {
  test('a target comfortably on screen stays put', () => {
    expect(needsScroll({ x: 0, y: 300, width: 390, height: 120 }, WINDOW)).toBe(false);
  });
  test('a target below the fold is scrolled to', () => {
    expect(needsScroll({ x: 0, y: 760, width: 390, height: 300 }, WINDOW)).toBe(true);
  });
  test('a target under the status bar is scrolled to', () => {
    expect(needsScroll({ x: 0, y: 10, width: 390, height: 60 }, WINDOW)).toBe(true);
  });
});
