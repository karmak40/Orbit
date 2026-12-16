import { Linking } from 'react-native';

/**
 * The one public contact address — Settings' "Send feedback", the crash
 * screen's "Send error details", legal/*.md and the store listings all use
 * it. A business address on the developer's domain rather than a personal
 * inbox: on Google Play it is shown publicly in the listing.
 */
export const SUPPORT_EMAIL = 'support@onyxsystems.ch';

/**
 * Opens the user's mail app with a message to support, prefilled but not
 * sent — the user sees exactly what goes out and decides. Nothing leaves the
 * device through Orbit itself.
 *
 * Resolves false when there's no mail app to hand it to (common on Android
 * emulators and some de-Googled phones), so the caller can show the address
 * instead of silently doing nothing.
 */
export async function openSupportEmail(subject: string, body?: string): Promise<boolean> {
  const query = [`subject=${encodeURIComponent(subject)}`];
  if (body) query.push(`body=${encodeURIComponent(body)}`);
  try {
    await Linking.openURL(`mailto:${SUPPORT_EMAIL}?${query.join('&')}`);
    return true;
  } catch {
    return false;
  }
}
