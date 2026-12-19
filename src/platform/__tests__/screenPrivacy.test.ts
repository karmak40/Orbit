import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

import { setScreenPrivacy } from '../screenPrivacy';

jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
  enableAppSwitcherProtectionAsync: jest.fn(async () => {}),
  disableAppSwitcherProtectionAsync: jest.fn(async () => {}),
}));

const sc = ScreenCapture as jest.Mocked<typeof ScreenCapture>;

function onPlatform(os: typeof Platform.OS) {
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
}

describe('setScreenPrivacy', () => {
  beforeEach(() => jest.clearAllMocks());

  test('Android: lock on blocks capture (FLAG_SECURE also blanks Recents)', async () => {
    onPlatform('android');
    await setScreenPrivacy(true);
    expect(sc.preventScreenCaptureAsync).toHaveBeenCalled();
    expect(sc.enableAppSwitcherProtectionAsync).not.toHaveBeenCalled();
  });

  test('iOS: lock on blocks capture and blurs the app-switcher snapshot at full strength', async () => {
    onPlatform('ios');
    await setScreenPrivacy(true);
    expect(sc.preventScreenCaptureAsync).toHaveBeenCalled();
    expect(sc.enableAppSwitcherProtectionAsync).toHaveBeenCalledWith(1.0);
  });

  test('iOS: lock off lifts both', async () => {
    onPlatform('ios');
    await setScreenPrivacy(false);
    expect(sc.allowScreenCaptureAsync).toHaveBeenCalled();
    expect(sc.disableAppSwitcherProtectionAsync).toHaveBeenCalled();
  });

  test('a failing native call never throws into the app', async () => {
    onPlatform('ios');
    sc.enableAppSwitcherProtectionAsync.mockRejectedValueOnce(new Error('not available'));
    await expect(setScreenPrivacy(true)).resolves.toBeUndefined();
  });

  test('web: nothing to protect, nothing called', async () => {
    onPlatform('web');
    await setScreenPrivacy(true);
    expect(sc.preventScreenCaptureAsync).not.toHaveBeenCalled();
  });
});
