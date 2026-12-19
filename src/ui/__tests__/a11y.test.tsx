import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '../../i18n';
import { BottomNav } from '../BottomNav';
import { PinKeypad } from '../PinKeypad';
import { ScoreRing } from '../ScoreRing';
import { fontScaleCap, type as themeType } from '../theme';
import { ToggleRow } from '../Toggle';

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe('screen-reader names (A2)', () => {
  test('a toggle is announced by its visible label, with its state', () => {
    const onChange = jest.fn();
    render(<ToggleRow label="Passcode lock" sub="Required to open the app" value={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Passcode lock' });
    expect(sw.props.accessibilityHint).toBe('Required to open the app');
    fireEvent(sw, 'valueChange', true);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  test('icon-only keypad keys have names, and the dots say how far along you are', () => {
    render(<PinKeypad filled={2} onDigit={() => {}} onDelete={() => {}} onBiometric={() => {}} biometricName="Fingerprint" />);
    // Named after the device's own method — never "Face ID" on a fingerprint phone (U4).
    expect(screen.getByRole('button', { name: 'Unlock with Fingerprint' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete last digit' })).toBeTruthy();
    expect(screen.getByLabelText('2 of 4 digits entered')).toBeTruthy();
  });

  test('without Face ID the empty corner key is not focusable', () => {
    render(<PinKeypad filled={0} onDigit={() => {}} onDelete={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Unlock with Face ID' })).toBeNull();
  });
});

describe('large system font (A3)', () => {
  test('tab labels stay on one line and shrink instead of breaking mid-word', () => {
    render(
      <BottomNav
        active="home"
        inset={0}
        onLogPress={() => {}}
        items={[
          { key: 'home', label: 'Home', onPress: () => {} },
          { key: 'people', label: 'People', onPress: () => {} },
          { key: 'timeline', label: 'Хронологія', onPress: () => {} },
          { key: 'awards', label: 'Awards', onPress: () => {} },
        ]}
      />
    );
    const label = screen.getByText('Хронологія');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(label.props.maxFontSizeMultiplier).toBe(fontScaleCap.compact);
  });

  test('text inside the score ring and keypad circles is capped', () => {
    render(<ScoreRing score={90} displayScore={90} ringColor="#000" />);
    expect(screen.getByText('90').props.maxFontSizeMultiplier).toBe(fontScaleCap.fixed);
    render(<PinKeypad filled={0} onDigit={() => {}} onDelete={() => {}} />);
    expect(screen.getByText('7').props.maxFontSizeMultiplier).toBe(fontScaleCap.fixed);
  });

  test('no text style in the theme is below 12px', () => {
    for (const [name, style] of Object.entries(themeType)) {
      expect([name, (style as { fontSize: number }).fontSize >= 12]).toEqual([name, true]);
    }
  });
});
