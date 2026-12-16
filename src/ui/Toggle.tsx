import { StyleSheet, Switch, Text, View } from 'react-native';

import { color, space, type } from './theme';

export type ToggleRowProps = {
  label: string;
  sub: string;
  value: boolean;
  onChange: (v: boolean) => void;
  /** Omits the bottom divider — pass on the last row in a group. */
  last?: boolean;
  /** Dims the row and ignores taps — e.g. Face ID before a passcode is set. */
  disabled?: boolean;
};

/** A labelled on/off row — Settings' question/reminder/privacy toggles, and Onboarding's privacy step. */
export function ToggleRow({ label, sub, value, onChange, last, disabled }: ToggleRowProps) {
  return (
    <View style={[styles.row, !last && styles.divider, disabled && styles.disabled]}>
      {/* The texts are read as the switch's label and hint — hide them so a
          screen reader doesn't stop on them a second time. */}
      <View style={{ flex: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        // Without these TalkBack/VoiceOver announce just "switch, off" — the
        // visible label beside it is a separate, unlinked Text.
        accessibilityLabel={label}
        accessibilityHint={sub}
        // No explicit accessibilityRole/State: Switch already reports both, and
        // on web an explicit role lands on an extra focusable, unnamed wrapper.
        trackColor={{ false: color.cardBorderStrong, true: color.olive }}
        thumbColor={color.card}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: color.cardBorder },
  disabled: { opacity: 0.45 },
  label: { ...type.label, color: color.ink },
  sub: { ...type.metaSm, color: color.faint, marginTop: 1 },
});
