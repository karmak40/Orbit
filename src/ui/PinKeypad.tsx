import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { color, font, fontScaleCap } from './theme';

const DIGIT_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
] as const;

function FaceIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color.onInkSoft} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2M20 8V6a2 2 0 0 0-2-2h-2M20 16v2a2 2 0 0 1-2 2h-2" />
      <Circle cx={9} cy={11} r={1} fill={color.onInkSoft} stroke="none" />
      <Circle cx={15} cy={11} r={1} fill={color.onInkSoft} stroke="none" />
      <Path d="M9 15c.8.7 1.9 1 3 1s2.2-.3 3-1" />
    </Svg>
  );
}

function FingerprintIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color.onInkSoft} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M6.5 6.5A7.5 7.5 0 0 1 19.5 11v1.5" />
      <Path d="M4.5 10a7.5 7.5 0 0 1 .8-2" />
      <Path d="M8 19.5c1-1.6 1.5-3.5 1.5-5.5v-2a2.5 2.5 0 0 1 5 0v1.5" />
      <Path d="M12 12v2c0 2.8-.8 5.3-2.3 7.2" />
      <Path d="M17 14.5c0 2-.4 3.9-1 5.6" />
      <Path d="M4.8 14c.1 1.3.1 2.6-.3 3.8" />
    </Svg>
  );
}

function DeleteIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color.onInkSoft} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M9 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-6-6 6-6Z" />
      <Path d="M13 10l4 4M17 10l-4 4" />
    </Svg>
  );
}

export type PinKeypadProps = {
  /** Digits entered so far (0–`max`). */
  filled: number;
  max?: number;
  /** Flashes the dots red and shakes — a wrong code or a mismatch. */
  error?: boolean;
  onDigit: (digit: string) => void;
  onDelete: () => void;
  /** Omit to hide the Face ID key entirely (e.g. during passcode creation). */
  onBiometric?: () => void;
  /** The biometric method's name for the key's label ("Fingerprint", "Face ID"…). */
  biometricName?: string;
  /** Which glyph the biometric key shows. */
  biometricGlyph?: 'face' | 'fingerprint';
  /** Digit and delete keys inert (the wait after too many wrong codes). Face ID stays usable. */
  disabled?: boolean;
};

/** The design's dark PIN entry (design/Dating Tracker.dc.html:122-135) — 4 dots, a 3×4 numeric grid with Face ID and delete in the corners. Shared by `Lock` (unlock) and `PasscodeSetup` (create/confirm). */
export function PinKeypad({ filled, max = 4, error, onDigit, onDelete, onBiometric, biometricName, biometricGlyph = 'face', disabled }: PinKeypadProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.root}>
      <View
        style={styles.dots}
        accessible
        accessibilityLabel={t('pin.digitsEntered', { count: filled, max })}
        accessibilityLiveRegion="polite">
        {Array.from({ length: max }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              i < filled && (error ? styles.dotError : styles.dotFilled),
            ]}
          />
        ))}
      </View>

      <View style={styles.grid}>
        {DIGIT_ROWS.map((row) => (
          <View key={row.join('')} style={styles.row}>
            {row.map((d) => (
              <Pressable
                key={d}
                onPress={() => onDigit(d)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: !!disabled }}
                style={[styles.key, disabled && styles.keyDisabled]}>
                <Text style={styles.keyLabel} maxFontSizeMultiplier={fontScaleCap.fixed}>{d}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        <View style={styles.row}>
          <Pressable
            onPress={onBiometric}
            disabled={!onBiometric}
            accessibilityRole="button"
            accessibilityLabel={onBiometric ? t('pin.useBiometric', { method: biometricName ?? t('biometric.method.generic') }) : undefined}
            // An empty placeholder when Face ID is off — not something to land on.
            accessible={!!onBiometric}
            style={[styles.key, styles.keyGhost]}>
            {onBiometric ? biometricGlyph === 'fingerprint' ? <FingerprintIcon /> : <FaceIcon /> : null}
          </Pressable>
          <Pressable onPress={() => onDigit('0')} accessibilityRole="button" style={styles.key}>
            <Text style={styles.keyLabel} maxFontSizeMultiplier={fontScaleCap.fixed}>0</Text>
          </Pressable>
          <Pressable
            onPress={onDelete}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t('pin.deleteDigit')}
            style={[styles.key, styles.keyGhost]}>
            <DeleteIcon />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const KEY_SIZE = 62;

const styles = StyleSheet.create({
  root: { alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 16, marginBottom: 40 },
  dot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: 'rgba(242,236,227,.35)',
    backgroundColor: 'transparent',
  },
  dotFilled: { backgroundColor: color.goldLight, borderColor: color.goldLight },
  dotError: { backgroundColor: color.coral, borderColor: color.coral },
  grid: { gap: 18 },
  row: { flexDirection: 'row', gap: 22 },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    backgroundColor: 'rgba(242,236,227,.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDisabled: { opacity: 0.35 },
  keyGhost: { backgroundColor: 'transparent' },
  keyLabel: { fontFamily: font.serif, fontSize: 26, color: color.onInk },
});
