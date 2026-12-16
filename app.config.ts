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
export default ({ config }: ConfigContext): ExpoConfig => {
  const isProduction = process.env.EAS_BUILD_PROFILE === 'production';
  const blocked = config.android?.blockedPermissions ?? [];

  return {
    ...config,
    name: config.name ?? 'Orbit',
    slug: config.slug ?? 'orbit-dating-app',
    android: {
      ...config.android,
      blockedPermissions: isProduction
        ? [...blocked, 'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE']
        : blocked,
    },
  };
};
