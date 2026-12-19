import { Linking } from 'react-native';

/**
 * Where the privacy policy and terms live: static pages on the developer's
 * site, built from legal/*.md by scripts/build-legal.mjs. Keep the path
 * scheme in step with that script's `pagePath` (English at the root, other
 * languages in a subfolder) — src/platform/__tests__/legal.test.ts checks it.
 */
export const LEGAL_BASE_URL = 'https://onyxsystems.ch/orbit';

export type LegalDoc = 'privacy' | 'terms';
const TRANSLATED = ['de', 'ru', 'uk'] as const;

export function legalUrl(doc: LegalDoc, language: string): string {
  const lang = language.split('-')[0];
  const sub = (TRANSLATED as readonly string[]).includes(lang) ? `${lang}/` : '';
  return `${LEGAL_BASE_URL}/${doc}/${sub}`;
}

/**
 * Opens the page in the user's browser. Orbit only hands the link over — the
 * request comes from the browser, which is why this works even in the
 * Android build that has no INTERNET permission. Resolves false if nothing
 * can open it, so the caller can show the address instead.
 */
export async function openLegal(doc: LegalDoc, language: string): Promise<boolean> {
  try {
    await Linking.openURL(legalUrl(doc, language));
    return true;
  } catch {
    return false;
  }
}
