import { Linking } from 'react-native';

import { openSupportEmail, SUPPORT_EMAIL } from '../support';

describe('openSupportEmail', () => {
  afterEach(() => jest.restoreAllMocks());

  test('addresses the business inbox, never a personal one', () => {
    expect(SUPPORT_EMAIL).toBe('support@onyxsystems.ch');
  });

  test('opens a prefilled mail to support', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await expect(openSupportEmail('Orbit feedback', 'Line 1\nLine 2')).resolves.toBe(true);
    expect(open).toHaveBeenCalledWith(
      'mailto:support@onyxsystems.ch?subject=Orbit%20feedback&body=Line%201%0ALine%202'
    );
  });

  test('reports a missing mail app instead of failing silently', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No Activity found to handle Intent'));
    await expect(openSupportEmail('Orbit feedback')).resolves.toBe(false);
  });
});
