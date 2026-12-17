import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends `app.json`, which holds the real config. The only addition here is
 * build-profile-dependent:
 *
 * Orbit never talks to a network ("Nothing is uploaded, ever"), so the
 * production build drops `android.permission.INTERNET` entirely — a promise a
 * user (or a store reviewer) can verify from the permission list. Development
 * and preview builds keep it: the dev client needs it to reach Metro.
 *
 * ACCESS_NETWORK_STATE goes with it: with no network access there is nothing
 * to check. (Push and the Play install-referrer service, which libraries pull
 * in but Orbit never uses, are blocked for every profile in app.json.)
 *
 * If a networked feature is ever added (OTA updates, leaderboard, AI), this is
 * the line to revisit — together with legal/privacy.*.md, store/listing and
 * the Play Data safety answers in store/play-console.md.
 */
export type AppVariant = 'production' | 'preview' | 'development';

/**
 * Which app this build is (R5). Each variant has its own application id, so a
 * preview or dev-client build installs next to the store app instead of over
 * it — which would otherwise replace someone's real journal with a test build
 * (Android refuses the install, or a tester uninstalls to make room and loses
 * the data). Set by `APP_VARIANT` in eas.json; a local build without it is
 * the production app, as before.
 */
export function appVariant(env: Record<string, string | undefined> = process.env): AppVariant {
  const v = env.APP_VARIANT ?? env.EAS_BUILD_PROFILE;
  return v === 'preview' || v === 'development' ? v : 'production';
}

const VARIANTS: Record<AppVariant, { idSuffix: string; nameSuffix: string; schemeSuffix: string }> = {
  production: { idSuffix: '', nameSuffix: '', schemeSuffix: '' },
  preview: { idSuffix: '.preview', nameSuffix: ' (Preview)', schemeSuffix: '-preview' },
  development: { idSuffix: '.dev', nameSuffix: ' (Dev)', schemeSuffix: '-dev' },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const isProduction = process.env.EAS_BUILD_PROFILE === 'production';
  const blocked = config.android?.blockedPermissions ?? [];
  const variant = VARIANTS[appVariant()];
  const scheme = typeof config.scheme === 'string' ? config.scheme : 'orbit';

  return {
    ...config,
    name: (config.name ?? 'Orbit') + variant.nameSuffix,
    slug: config.slug ?? 'orbit-dating-app',
    // Two installed apps claiming orbit:// would make Android ask which one opens a link.
    scheme: scheme + variant.schemeSuffix,
    ios: {
      ...config.ios,
      bundleIdentifier: (config.ios?.bundleIdentifier ?? 'app.orbit.tracker') + variant.idSuffix,
    },
    android: {
      ...config.android,
      package: (config.android?.package ?? 'app.orbit.tracker') + variant.idSuffix,
      blockedPermissions: isProduction
        ? [...blocked, 'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE']
        : blocked,
    },
  };
};
