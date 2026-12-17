import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import appConfig, { appVariant } from '../../app.config';

const root = join(__dirname, '../..');
const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));

function configFor(variant: string | undefined) {
  const prev = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return appConfig({ config: appJson.expo } as any);
  } finally {
    if (prev === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = prev;
  }
}

describe('build variants (R5)', () => {
  test('production keeps the store identity', () => {
    const c = configFor('production');
    expect(c.android?.package).toBe('app.orbit.tracker');
    expect(c.ios?.bundleIdentifier).toBe('app.orbit.tracker');
    expect(c.name).toBe('Orbit');
    expect(c.scheme).toBe('orbit');
  });

  test('preview installs next to it, not over it', () => {
    const c = configFor('preview');
    expect(c.android?.package).toBe('app.orbit.tracker.preview');
    expect(c.ios?.bundleIdentifier).toBe('app.orbit.tracker.preview');
    expect(c.name).toBe('Orbit (Preview)');
    expect(c.scheme).toBe('orbit-preview');
  });

  test('a local build with no variant set is the production app', () => {
    expect(appVariant({})).toBe('production');
    expect(appVariant({ EAS_BUILD_PROFILE: 'preview' })).toBe('preview');
    expect(appVariant({ APP_VARIANT: 'nonsense' })).toBe('production');
  });

  test('every EAS profile names its variant', () => {
    for (const name of ['development', 'preview', 'production']) {
      expect(eas.build[name].env.APP_VARIANT).toBe(name);
    }
  });

  test('version numbers live on EAS, and only production bumps them', () => {
    expect(eas.cli.appVersionSource).toBe('remote');
    expect(eas.build.production.autoIncrement).toBe(true);
  });
});

describe('store submission (R6)', () => {
  test('the Play key path is ignored by git', () => {
    const keyPath: string = eas.submit.production.android.serviceAccountKeyPath;
    const ignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(keyPath.startsWith('./secrets/')).toBe(true);
    expect(ignore).toMatch(/^\/secrets\/$/m);
  });

  test('uploads land on the internal track as a draft', () => {
    expect(eas.submit.production.android.track).toBe('internal');
    expect(eas.submit.production.android.releaseStatus).toBe('draft');
  });
});
