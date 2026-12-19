/**
 * The Play Data safety answer ("No data collected or shared"), the privacy
 * policy and the store listing all rest on a few facts about the build. This
 * test fails when one of them stops being true, so the declarations can't
 * silently become false. If it fails on purpose (a networked feature, crash
 * reporting), update store/play-console.md, legal/ and store/listing/ too.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import appConfig from '../../app.config';
import { DEFAULT_FLAGS } from '../../src/core/features';

const root = join(__dirname, '../..');
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function blockedFor(profile: string): string[] {
  const prev = process.env.EAS_BUILD_PROFILE;
  process.env.EAS_BUILD_PROFILE = profile;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out = appConfig({ config: appJson.expo } as any);
    return out.android?.blockedPermissions ?? [];
  } finally {
    if (prev === undefined) delete process.env.EAS_BUILD_PROFILE;
    else process.env.EAS_BUILD_PROFILE = prev;
  }
}

describe('privacy guard — what the Data safety answer depends on', () => {
  test('the production build has no network permission', () => {
    expect(blockedFor('production')).toEqual(
      expect.arrayContaining(['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'])
    );
  });

  test('push and install-referrer, pulled in by libraries, are blocked in every build', () => {
    for (const profile of ['production', 'preview', 'development']) {
      expect(blockedFor(profile)).toEqual(
        expect.arrayContaining([
          'com.google.android.c2dm.permission.RECEIVE',
          'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
        ])
      );
    }
  });

  test('Android system backup stays off', () => {
    expect(appJson.expo.android.allowBackup).toBe(false);
  });

  test('no analytics, ads, crash-reporting or OTA dependencies', () => {
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    const banned = deps.filter((d) =>
      /analytics|crashlytics|sentry|bugsnag|amplitude|mixpanel|segment|appsflyer|adjust|admob|google-mobile-ads|facebook|expo-updates|expo-insights|@react-native-firebase|datadog|posthog/i.test(
        d
      )
    );
    expect(banned).toEqual([]);
  });

  test('no network calls in app code', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) {
          if (name !== '__tests__') walk(p);
        } else if (/\.(ts|tsx)$/.test(name)) {
          const src = readFileSync(p, 'utf8');
          if (/\bfetch\(|XMLHttpRequest|new WebSocket|EventSource\(|sendBeacon/.test(src)) offenders.push(p.slice(root.length + 1));
        }
      }
    };
    walk(join(root, 'src'));
    walk(join(root, 'app'));
    expect(offenders).toEqual([]);
  });

  test('networked feature flags stay off', () => {
    expect(DEFAULT_FLAGS.aiReflections).toBe(false);
    expect(DEFAULT_FLAGS.friendsLeaderboard).toBe(false);
  });
});

describe('store-screenshot hook', () => {
  it('only reads its URL parameter in development web builds', () => {
    const src = readFileSync(join(root, 'src/dev/storeShots.ts'), 'utf8');
    expect(src).toMatch(/if \(!__DEV__ \|\| Platform\.OS !== 'web'/);
  });
});

describe('permissions the app cannot start without', () => {
  it('keeps DETECT_SCREEN_CAPTURE: expo-screen-capture registers a screenshot callback at launch and Android 14+ crashes without it', () => {
    for (const profile of ['development', 'preview', 'production']) {
      const blocked = blockedFor(profile);
      expect(blocked).not.toContain('android.permission.DETECT_SCREEN_CAPTURE');
    }
  });
});
