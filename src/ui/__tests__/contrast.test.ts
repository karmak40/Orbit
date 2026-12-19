import { STATUSES } from '../../core/model';
import { color, scoreTextColor } from '../theme';

/**
 * WCAG 2.1 AA for the colour pairs the app actually renders text in: 4.5:1
 * for body-size text (everything in Orbit under 24 px). Fails the build if a
 * token change makes any of them unreadable again (release audit A1).
 */

type RGB = [number, number, number];

function parse(c: string): RGB {
  const rgba = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgba) return [+rgba[1], +rgba[2], +rgba[3]];
  const h = c.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function alphaOf(c: string): number {
  const m = c.match(/rgba\([^)]*,\s*([\d.]+)\)/);
  return m ? +m[1] : 1;
}

/** `fg` painted over `bg` at `fg`'s own alpha (or at `a`). */
function over(fg: string, bg: string, a = alphaOf(fg)): RGB {
  const f = parse(fg);
  const b = parse(bg);
  return f.map((x, i) => Math.round(x * a + b[i] * (1 - a))) as RGB;
}

function luminance([r, g, b]: RGB): number {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;
const LIGHT_BACKGROUNDS = { card: color.card, surface: color.surface, chip: color.chip } as const;

describe('text on light backgrounds meets WCAG AA', () => {
  const textTokens = {
    ink: color.ink,
    text: color.text,
    textSoft: color.textSoft,
    textMuted: color.textMuted,
    muted: color.muted,
    faint: color.faint,
    red: color.red,
    olive: color.olive,
    coralText: color.coralText,
    goldText: color.goldText,
  };
  for (const [name, fg] of Object.entries(textTokens)) {
    for (const [bgName, bg] of Object.entries(LIGHT_BACKGROUNDS)) {
      test(`${name} on ${bgName}`, () => {
        expect(contrast(parse(fg), parse(bg))).toBeGreaterThanOrEqual(AA);
      });
    }
  }

  test.each([
    ['coral chip', color.coral, color.coralText],
    ['gold chip', color.gold, color.goldText],
    ['green chip', color.olive, color.olive],
    ['red chip', color.red, color.red],
  ])('selected %s label on its 10%% tint', (_, tone, label) => {
    const bg = over(tone, color.surface, 0.1);
    expect(contrast(parse(label), bg)).toBeGreaterThanOrEqual(AA);
  });

  test.each(STATUSES.map((s) => [s.label, s.color]))('status label "%s"', (_, c) => {
    for (const bg of Object.values(LIGHT_BACKGROUNDS)) {
      expect(contrast(parse(c), parse(bg))).toBeGreaterThanOrEqual(AA);
    }
  });

  test.each([20, 60, 90])('score %i in its band colour', (score) => {
    for (const bg of Object.values(LIGHT_BACKGROUNDS)) {
      expect(contrast(parse(scoreTextColor(score)), parse(bg))).toBeGreaterThanOrEqual(AA);
    }
  });
});

describe('text on filled buttons and dark cards meets WCAG AA', () => {
  test('label on the coral primary button', () => {
    expect(contrast(parse(color.onAccent), parse(color.coral))).toBeGreaterThanOrEqual(AA);
  });
  test('label on the red destructive button', () => {
    expect(contrast(parse(color.onAccent), parse(color.red))).toBeGreaterThanOrEqual(AA);
  });
  test.each(color.inkGradient)('onInk, onInkSoft and goldLight on the ink card (%s)', (ink) => {
    for (const fg of [color.onInk, color.onInkSoft, color.goldLight]) {
      expect(contrast(over(fg, ink), parse(ink))).toBeGreaterThanOrEqual(AA);
    }
  });
});
