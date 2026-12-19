/**
 * Scheduled local reminders — post-date nudge and weekly reflection. Always
 * local (`scheduleNotificationAsync`), never a push token, never a server.
 * Web has no meaningful notification story here (no dev/validation need for
 * it), so every function below is a no-op on `Platform.OS === 'web'`.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Before U3 this one id was a daily 21:00 nudge; still cancelled so an updated install doesn't keep it. */
const LEGACY_DAILY_NUDGE_ID = 'orbit.postDateNudge';
/**
 * The mornings after Friday and Saturday night — when there's most likely an
 * evening to log, and never in the middle of one. expo-notifications weekdays
 * run 1 = Sunday … 7 = Saturday.
 */
export const POST_DATE_NUDGES = [
  { id: 'orbit.postDateNudge.sat', weekday: 7, hour: 10, minute: 30 },
  { id: 'orbit.postDateNudge.sun', weekday: 1, hour: 10, minute: 30 },
] as const;
const NUDGE_IDS = [LEGACY_DAILY_NUDGE_ID, ...POST_DATE_NUDGES.map((n) => n.id)];
const WEEKLY_REFLECTION_ID = 'orbit.weeklyReflection';

if (Platform.OS !== 'web') {
  // Without a handler, a notification that fires while the app is in the
  // foreground is silently swallowed instead of shown.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function isNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const status = await Notifications.getPermissionsAsync();
  return status.granted;
}

/**
 * `ask: false` never shows the system prompt — for re-arming at launch, where a
 * prompt out of nowhere would be the first thing a new user sees (U9).
 */
export type ScheduleOptions = { ask?: boolean };

async function requestNotificationPermission({ ask = true }: ScheduleOptions = {}): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  if (!ask) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export type NotificationContent = { title: string; body: string };

/**
 * Saturday and Sunday mornings (POST_DATE_NUDGES). Orbit has no signal that a
 * date is happening — calendar access only covers yesterday and today, by
 * design — so it asks on the two mornings most likely to follow one, rather
 * than every night (U3).
 */
export async function schedulePostDateNudge(content: NotificationContent, options?: ScheduleOptions): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await cancelPostDateNudge();
  const granted = await requestNotificationPermission(options);
  if (!granted) return false;
  for (const { id, weekday, hour, minute } of POST_DATE_NUDGES) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute },
    });
  }
  return true;
}

export async function cancelPostDateNudge(): Promise<void> {
  if (Platform.OS === 'web') return;
  for (const id of NUDGE_IDS) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** Sunday evening, matching Settings' own "Sunday summary of your week" copy. */
export async function scheduleWeeklyReflection(content: NotificationContent, options?: ScheduleOptions): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await Notifications.cancelScheduledNotificationAsync(WEEKLY_REFLECTION_ID).catch(() => {});
  const granted = await requestNotificationPermission(options);
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: WEEKLY_REFLECTION_ID,
    content,
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 18, minute: 0 },
  });
  return true;
}

export async function cancelWeeklyReflection(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(WEEKLY_REFLECTION_ID).catch(() => {});
}
