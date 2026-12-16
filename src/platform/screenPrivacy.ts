import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

const KEY = 'orbit-lock';

/**
 * Keeps the journal off-screen wherever the OS would otherwise copy it:
 * screenshots, screen recordings and the app-switcher preview.
 *
 * - Android: FLAG_SECURE (`preventScreenCaptureAsync`) blocks screenshots and
 *   recordings and blanks the Recents thumbnail, all in one.
 * - iOS: `preventScreenCaptureAsync` hides content from screenshots and
 *   recordings; the app-switcher snapshot needs its own native blur, applied
 *   by the system at the moment it takes the snapshot. A React overlay
 *   rendered on `AppState` 'inactive' can arrive a frame too late for it.
 *
 * On while the passcode lock is on, off otherwise. Best effort: failure (no
 * native module, as in Expo Go on some versions, or the web build) must never
 * break the app, so it resolves either way.
 */
export async function setScreenPrivacy(enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  const tasks: Promise<void>[] = [
    enabled ? ScreenCapture.preventScreenCaptureAsync(KEY) : ScreenCapture.allowScreenCaptureAsync(KEY),
  ];
  if (Platform.OS === 'ios') {
    tasks.push(
      enabled
        ? ScreenCapture.enableAppSwitcherProtectionAsync(1.0)
        : ScreenCapture.disableAppSwitcherProtectionAsync()
    );
  }
  await Promise.allSettled(tasks);
}
