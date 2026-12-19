/**
 * Store-screenshot mode — development web build only. Lets
 * scripts/store-screenshots.mjs put the app into a known state with a URL
 * parameter, because the headless browser it uses can't click (DevTools
 * remote debugging may be disabled by machine policy).
 *
 *   ?storeShots=setup&lang=de   onboarding done, tour skipped, language
 *                               pinned, sample data loaded, lock off
 *   ?storeShots=lock            sets a throwaway passcode and turns the lock on
 *   ?storeShots=log             /log opens with a half-filled form
 *   ?storeShots=1               any value: hide the "sample data" banner
 *
 * Inert in production: `__DEV__` is false there and the bundler drops every
 * branch below. Nothing here reads or writes anything but the local journal.
 */
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { ACTIVITIES, QUESTION_IDS, SUPPORTED_LOCALES, type SupportedLocale } from '../core/model';
import type { LogDraft, OrbitData } from '../data/store';
import { setPasscode } from '../platform/passcode';

/** Only ever set inside a throwaway headless browser profile. */
export const STORE_SHOT_PIN = '2580';

function param(name: string): string | null {
  if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

export function storeShotScene(): string | null {
  return param('storeShots');
}

/** The log form as it looks mid-entry, for the "log a date" screenshot. */
export function storeShotLogDraft(fresh: LogDraft): LogDraft | null {
  if (storeShotScene() !== 'log') return null;
  return {
    ...fresh,
    personId: 'maya',
    activity: ACTIVITIES[2],
    answers: {
      ...fresh.answers,
      [QUESTION_IDS.chemistry]: { kind: 'scale5', value: 5 },
      [QUESTION_IDS.conversation]: { kind: 'scale5', value: 4 },
    },
  };
}

export function useStoreShotsSetup(data: OrbitData): void {
  const scene = storeShotScene();
  const done = useRef(false);

  useEffect(() => {
    if (!scene || !data.ready || done.current) return;
    done.current = true;
    const now = new Date().toISOString();
    (async () => {
      if (scene === 'setup') {
        const lang = param('lang');
        await data.saveSettings({
          onboardedAt: now,
          tourDoneAt: now,
          language: (SUPPORTED_LOCALES as readonly string[]).includes(lang ?? '') ? (lang as SupportedLocale) : 'system',
          privacy: { lock: false, hideNames: false, biometric: false },
        });
        await data.fillDemo();
      } else if (scene === 'lock') {
        await setPasscode(STORE_SHOT_PIN);
        await data.saveSettings({ privacy: { ...data.settings.privacy, lock: true } });
      }
    })().catch((e) => console.warn('storeShots setup failed', e));
  }, [scene, data]);

  useEffect(() => {
    if (!scene || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = '[data-testid="demo-banner"]{display:none!important}';
    document.head.appendChild(style);
    return () => style.remove();
  }, [scene]);
}
