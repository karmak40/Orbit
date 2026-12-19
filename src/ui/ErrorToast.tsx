import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, radius, space, type } from './theme';

export type ErrorToastProps = {
  message: string | null;
  onDismiss: () => void;
};

/**
 * A short, dismissible notice for an action that failed — so a failed write
 * never looks like it worked. Hides itself after a few seconds; tapping it
 * dismisses it at once. Render it last inside a screen's root view.
 */
export function ErrorToast({ message, onDismiss }: ErrorToastProps) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDismiss, 4000);
    return () => clearTimeout(timer);
  }, [message, onDismiss]);

  if (!message) return null;
  return (
    <Pressable
      onPress={onDismiss}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.toast, { top: insets.top + space.md }]}>
      <Text style={styles.text}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: space.gutter,
    right: space.gutter,
    backgroundColor: color.ink,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  text: { ...type.metaSm, color: color.onInk, textAlign: 'center' },
});
