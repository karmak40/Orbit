import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { cancelPostDateNudge, schedulePostDateNudge } from '../notifications';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DAILY: 'daily', WEEKLY: 'weekly' },
}));

const n = Notifications as jest.Mocked<typeof Notifications>;
const content = { title: 'How was last night?', body: 'If you had a date, log it while it’s still fresh.' };

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
});

describe('post-date nudge (U3)', () => {
  test('asks on Saturday and Sunday mornings only — never daily, never mid-evening', async () => {
    expect(await schedulePostDateNudge(content)).toBe(true);
    const triggers = n.scheduleNotificationAsync.mock.calls.map(([req]) => req.trigger);
    expect(triggers).toEqual([
      { type: 'weekly', weekday: 7, hour: 10, minute: 30 },
      { type: 'weekly', weekday: 1, hour: 10, minute: 30 },
    ]);
  });

  test('rescheduling clears the old daily 21:00 reminder from earlier versions', async () => {
    await schedulePostDateNudge(content);
    const cancelled = n.cancelScheduledNotificationAsync.mock.calls.map(([id]) => id);
    expect(cancelled).toEqual(expect.arrayContaining(['orbit.postDateNudge', 'orbit.postDateNudge.sat', 'orbit.postDateNudge.sun']));
  });

  test('turning it off cancels both mornings', async () => {
    await cancelPostDateNudge();
    expect(n.cancelScheduledNotificationAsync).toHaveBeenCalledWith('orbit.postDateNudge.sat');
    expect(n.cancelScheduledNotificationAsync).toHaveBeenCalledWith('orbit.postDateNudge.sun');
  });

  test('without permission nothing is scheduled', async () => {
    n.getPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    n.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    expect(await schedulePostDateNudge(content)).toBe(false);
    expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

describe('re-arming at launch (U9)', () => {
  test('ask: false never shows the system prompt', async () => {
    n.getPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
    expect(await schedulePostDateNudge(content, { ask: false })).toBe(false);
    expect(n.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(n.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  test('ask: false still re-arms when permission was granted before', async () => {
    expect(await schedulePostDateNudge(content, { ask: false })).toBe(true);
    expect(n.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(n.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });
});
