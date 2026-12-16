import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LEGAL_BASE_URL, legalUrl } from '../legal';

const root = join(__dirname, '../../..');

describe('legal links', () => {
  test('English lives at the root, other languages in a subfolder', () => {
    expect(legalUrl('privacy', 'en')).toBe('https://onyxsystems.ch/orbit/privacy/');
    expect(legalUrl('terms', 'de-CH')).toBe('https://onyxsystems.ch/orbit/terms/de/');
    expect(legalUrl('privacy', 'ru')).toBe('https://onyxsystems.ch/orbit/privacy/ru/');
    expect(legalUrl('privacy', 'fr')).toBe('https://onyxsystems.ch/orbit/privacy/');
  });

  test('the app and the page builder agree on the base URL', () => {
    const op = JSON.parse(readFileSync(join(root, 'legal/operator.json'), 'utf8'));
    expect(op.baseUrl).toBe(LEGAL_BASE_URL);
  });

  test.each(['en', 'de', 'ru', 'uk'])('every app language has both documents (%s)', (lang) => {
    expect(existsSync(join(root, `legal/privacy.${lang}.md`))).toBe(true);
    expect(existsSync(join(root, `legal/terms.${lang}.md`))).toBe(true);
  });

  test('the builder uses the same path scheme', () => {
    const script = readFileSync(join(root, 'scripts/build-legal.mjs'), 'utf8');
    expect(script).toContain("lang === 'en' ? `${doc}/` : `${doc}/${lang}/`");
  });
});
