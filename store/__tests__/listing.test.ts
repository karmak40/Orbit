/**
 * Google Play store listing texts (store/listing/{lang}.json). Checks the
 * hard limits Play enforces and the metadata-policy rules it rejects
 * listings for, so a copy edit can't silently break submission.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LANGS = ['en', 'de', 'ru', 'uk'] as const;

type Listing = { title: string; shortDescription: string; fullDescription: string[] };
const load = (lang: string): Listing =>
  JSON.parse(readFileSync(join(__dirname, '..', 'listing', `${lang}.json`), 'utf8'));

// Play counts characters, not bytes: [...s] counts code points, which is what
// matters for Cyrillic and the em dashes used here.
const len = (s: string) => [...s].length;

describe.each(LANGS)('Play listing (%s)', (lang) => {
  const l = load(lang);
  const full = l.fullDescription.join('\n');

  test('fits Play limits: title 30, short 80, full 4000', () => {
    expect(len(l.title)).toBeLessThanOrEqual(30);
    expect(len(l.shortDescription)).toBeLessThanOrEqual(80);
    expect(len(full)).toBeLessThanOrEqual(4000);
  });

  test('starts with the app name', () => {
    expect(l.title.startsWith('Orbit')).toBe(true);
  });

  test('no ranking, price or call-to-action claims Play rejects in metadata', () => {
    const banned = /\b(best|#1|number one|top|free|download now|install now|kostenlos|gratis|beste|бесплатн|лучш|безкоштовн|найкращ)/i;
    expect(l.title).not.toMatch(banned);
    expect(l.shortDescription).not.toMatch(banned);
    expect(full).not.toMatch(/#1|number one|download now|install now/i);
  });

  test('no emoji in the title or short description', () => {
    const emoji = /\p{Extended_Pictographic}/u;
    expect(l.title).not.toMatch(emoji);
    expect(l.shortDescription).not.toMatch(emoji);
  });

  test('no fake reviews or testimonials', () => {
    expect(full).not.toMatch(/★|stars?\b|“[^”]+” ?[—-] ?\w+|users say|reviews?\b/i);
  });

  test('contact is the public support address', () => {
    expect(full).toContain('support@onyxsystems.ch');
  });

  test('promises "Face ID" only by its generic name — Android has no Face ID', () => {
    expect(full).not.toMatch(/Face ID/);
  });
});

test('every language has the same section count, so none drifted behind', () => {
  const counts = LANGS.map((lang) => load(lang).fullDescription.length);
  expect(new Set(counts).size).toBe(1);
});
