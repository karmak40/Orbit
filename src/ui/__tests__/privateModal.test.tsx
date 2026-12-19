import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { AppLockedContext, PrivateModal } from '../PrivateModal';

function sheet(locked: boolean) {
  return (
    <AppLockedContext.Provider value={locked}>
      <PrivateModal visible transparent>
        <Text>Their name: Robin</Text>
      </PrivateModal>
    </AppLockedContext.Provider>
  );
}

describe('sheets and the lock screen (S11)', () => {
  test('an open sheet is hidden while the app is locked, and back once unlocked', () => {
    const view = render(sheet(true));
    expect(screen.queryByText('Their name: Robin')).toBeNull();
    view.rerender(sheet(false));
    expect(screen.getByText('Their name: Robin')).toBeTruthy();
  });

  test('no screen uses a plain react-native Modal — it would sit above the lock', () => {
    const root = join(__dirname, '..', '..', '..');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== '__tests__' && name !== 'node_modules') walk(path);
        } else if (/\.tsx?$/.test(name) && !path.endsWith('PrivateModal.tsx')) {
          const src = readFileSync(path, 'utf8');
          const rnImport = src.match(/import\s*\{([^}]*)\}\s*from\s*'react-native'/g) ?? [];
          if (rnImport.some((line) => /\bModal\b/.test(line))) offenders.push(relative(root, path));
        }
      }
    };
    walk(join(root, 'app'));
    walk(join(root, 'src'));
    expect(offenders).toEqual([]);
  });
});
