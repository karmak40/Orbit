import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authenticateWithBiometrics } from '../platform/biometrics';
import { formatWait } from '../core/pinThrottle';
import { attemptPasscode, passcodeLockoutRemaining, resetPasscodeAttempts } from '../platform/passcode';
import { ConfirmSheet } from './ConfirmSheet';
import { PinKeypad } from './PinKeypad';
import { useBiometric } from './useBiometric';
import { color, space, type } from './theme';

export type LockProps = {
  biometricEnabled: boolean;
  onUnlock: () => void;
  /** No account, nothing to verify identity against — recovery is an honest "turn the lock off", not a real reset. */
  onForgotPasscode: () => void;
};

/**
 * The design's "Welcome back" PIN screen (design/Dating Tracker.dc.html:122-135),
 * rendered directly by `app/_layout.tsx` — like `Splash`/`Onboarding` it's a
 * one-time gate, not a route. Tries Face ID automatically on mount when
 * enabled; the keypad underneath is always the fallback, never a dead end.
 */
export function Lock({ biometricEnabled, onUnlock, onForgotPasscode }: LockProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const triedBiometricRef = useRef(false);
  // After too many wrong codes: when the keypad opens again (epoch ms), and a
  // ticking "now" for the countdown. The real limit lives in attemptPasscode —
  // this only mirrors it so the screen can say how long.
  const biometric = useBiometric();
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const waitMs = Math.max(0, lockedUntil - now);
  const locked = waitMs > 0;

  // A wait started before the app was closed is still running when it reopens.
  useEffect(() => {
    passcodeLockoutRemaining()
      .then((ms) => {
        if (ms > 0) setLockedUntil(Date.now() + ms);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= lockedUntil) {
        setLockedUntil(0);
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  async function tryBiometric() {
    const ok = await authenticateWithBiometrics(t('lock.biometricPrompt'));
    if (ok) {
      // Face ID proves it's the owner — the count of wrong codes starts over.
      await resetPasscodeAttempts().catch(() => {});
      onUnlock();
    }
  }

  useEffect(() => {
    if (biometricEnabled && !triedBiometricRef.current) {
      triedBiometricRef.current = true;
      tryBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biometricEnabled]);

  async function digit(d: string) {
    if (locked || pin.length >= 4) return;
    // The "wrong code" message stays up until the next code is started.
    if (pin.length === 0) setAttemptsLeft(null);
    const next = pin + d;
    setError(false);
    setPin(next);
    if (next.length < 4) return;

    const result = await attemptPasscode(next);
    if (result.status === 'ok') {
      setAttemptsLeft(null);
      setTimeout(onUnlock, 200);
      return;
    }
    setError(true);
    if (result.waitMs > 0) {
      setNow(Date.now());
      setLockedUntil(Date.now() + result.waitMs);
    }
    setAttemptsLeft(result.status === 'wrong' ? result.attemptsBeforeWait : null);
    setTimeout(() => {
      setPin('');
      setError(false);
    }, 500);
  }

  const hint = locked
    ? t('lock.tooManyAttempts', { time: formatWait(waitMs) })
    : error || attemptsLeft !== null
      ? attemptsLeft !== null && attemptsLeft > 0 && attemptsLeft <= 2
        ? t('lock.wrongCodeAttemptsLeft', { count: attemptsLeft })
        : t('lock.wrongCode')
      : biometricEnabled
        ? t('lock.hintWithBiometric', { method: biometric.name })
        : t('lock.hintCodeOnly');

  function del() {
    setPin((p) => p.slice(0, -1));
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + 90 }]}>
      <LinearGradient colors={[color.coral, color.gold]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.glyph} />
      <Text style={styles.title}>{t('lock.welcomeBack')}</Text>
      <Text style={styles.hint} accessibilityLiveRegion="polite">
        {hint}
      </Text>

      <View style={{ marginTop: 30 }}>
        <PinKeypad
          filled={pin.length}
          error={error}
          onDigit={digit}
          onDelete={del}
          onBiometric={biometricEnabled ? tryBiometric : undefined}
          biometricName={biometric.name}
          biometricGlyph={biometric.method === 'fingerprint' || biometric.method === 'touchId' ? 'fingerprint' : 'face'}
          disabled={locked}
        />
      </View>

      <Pressable onPress={() => setForgotOpen(true)} accessibilityRole="button" hitSlop={10} style={styles.forgot}>
        <Text style={styles.forgotLabel}>{t('lock.forgotCode')}</Text>
      </Pressable>

      <ConfirmSheet
        visible={forgotOpen}
        title={t('lock.forgotConfirm.title')}
        body={t('lock.forgotConfirm.body')}
        cta={t('lock.forgotConfirm.cta')}
        onConfirm={() => {
          setForgotOpen(false);
          onForgotPasscode();
        }}
        onCancel={() => setForgotOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: color.ink,
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl,
  },
  glyph: { width: 46, height: 46, borderRadius: 23, marginBottom: 22 },
  title: { ...type.title, fontSize: 26, lineHeight: 31, color: color.onInk, marginBottom: 6 },
  // onInk tints, not faint/muted: those are tuned for light backgrounds and
  // drop under 3:1 on ink.
  hint: { ...type.metaSm, color: color.onInkSoft, textAlign: 'center' },
  forgot: { marginTop: 'auto', paddingTop: space.xxl, paddingHorizontal: space.md, paddingVertical: space.sm },
  forgotLabel: { ...type.action, color: color.onInkSoft },
});
