// Imported per weight rather than from the package root: the root re-exports all
// 18 Hanken weights, and Metro would bundle every one of them (~900 KB unused).
import { HankenGrotesk_400Regular } from '@expo-google-fonts/hanken-grotesk/400Regular';
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium';
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold';
import { HankenGrotesk_700Bold } from '@expo-google-fonts/hanken-grotesk/700Bold';
import { HankenGrotesk_800ExtraBold } from '@expo-google-fonts/hanken-grotesk/800ExtraBold';
import { InstrumentSerif_400Regular } from '@expo-google-fonts/instrument-serif/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { shouldAutoStartTour } from '../src/core/tour';
import { OrbitDataProvider, useOrbitData } from '../src/data/store';
import i18n, { resolveLocale } from '../src/i18n';
import { schedulePostDateNudge, scheduleWeeklyReflection } from '../src/platform/notifications';
import { clearPasscode } from '../src/platform/passcode';
import { setScreenPrivacy } from '../src/platform/screenPrivacy';
import { AppErrorScreen } from '../src/ui/AppErrorScreen';
import { DataRecovery } from '../src/ui/DataRecovery';
import { Lock } from '../src/ui/Lock';
import { useStoreShotsSetup } from '../src/dev/storeShots';
import { Onboarding, type OnboardingResult } from '../src/ui/Onboarding';
import { splashRemainingMs } from '../src/core/launch';
import { AppLockedContext } from '../src/ui/PrivateModal';
import { Splash } from '../src/ui/Splash';
import { color } from '../src/ui/theme';
import { TourProvider, useTour } from '../src/ui/Tour';

SplashScreen.preventAutoHideAsync().catch(() => {});


/**
 * A quick trip out of the app — answering a message mid-entry, the share
 * sheet, a permission dialog — doesn't re-lock it. Longer than this does.
 */
const LOCK_GRACE_MS = 30_000;

/**
 * Inside `OrbitDataProvider` (needs `useOrbitData`), so the animated splash's
 * minimum hold and the database's actual startup work — opening SQLite,
 * seeding built-in questions — run concurrently rather than back to back.
 */
function RootNavigator() {
  const data = useOrbitData();
  useStoreShotsSetup(data);
  const { t } = useTranslation();
  const [holdElapsed, setHoldElapsed] = useState(false);
  // Starts locked whenever the lock is on — including right after a cold
  // start — and only flips open via a correct PIN/Face ID, or right after
  // Onboarding creates a fresh passcode (no need to immediately re-prompt for
  // the code the user just typed). Leaving the app for longer than
  // LOCK_GRACE_MS re-locks it below.
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  // While the app isn't in the foreground, a plain cover hides the journal —
  // e.g. under Control Centre or a system dialog. The app-switcher snapshot
  // itself is covered natively (setScreenPrivacy, below); this is the backup.
  const [covered, setCovered] = useState(false);
  const leftAtRef = useRef<number | null>(null);

  // The full splash only on first launch; afterwards just until data is ready
  // (see src/core/launch.ts). Measured from mount, so loading time counts.
  const splashShownAt = useRef(Date.now());
  useEffect(() => {
    if (!data.ready) return;
    const wait = splashRemainingMs(!!data.settings.onboardedAt, splashShownAt.current, Date.now());
    const timer = setTimeout(() => setHoldElapsed(true), wait);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.ready]);

  // Keeps i18next in sync with Settings.language, whichever changed it —
  // onboarding, the Settings picker, or (on 'system') a fresh OS-locale read.
  useEffect(() => {
    if (!data.ready) return;
    const locale = resolveLocale(data.settings.language);
    if (i18n.language !== locale) i18n.changeLanguage(locale);
  }, [data.ready, data.settings.language]);

  const lockEnabled = data.ready && data.settings.privacy.lock;
  const lockEnabledRef = useRef(lockEnabled);
  lockEnabledRef.current = lockEnabled;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        setCovered(false);
        const leftAt = leftAtRef.current;
        leftAtRef.current = null;
        if (lockEnabledRef.current && leftAt !== null && Date.now() - leftAt > LOCK_GRACE_MS) {
          setSessionUnlocked(false);
        }
        return;
      }
      if (lockEnabledRef.current) setCovered(true);
      if (next === 'background' && leftAtRef.current === null) leftAtRef.current = Date.now();
    });
    return () => sub.remove();
  }, []);

  // With the lock on, the journal never appears in screenshots, screen
  // recordings or the app-switcher preview (see src/platform/screenPrivacy.ts).
  useEffect(() => {
    void setScreenPrivacy(lockEnabled);
  }, [lockEnabled]);

  // Re-arms reminders on every cold start — scheduled local notifications
  // don't survive a reinstall, but `Settings.reminders` does, so a fresh
  // process needs to bring the OS back in sync with what's already been
  // chosen rather than waiting for the user to re-toggle it in Settings.
  // Skipped while `corrupted`, when `settings` is just the in-memory default
  // rather than the user's real, unreadable choice. Never asks for permission
  // (`ask: false`): a system prompt at launch, before onboarding and with no
  // context, is the one most people refuse — and Android won't ask twice (U9).
  useEffect(() => {
    if (!data.ready || data.corrupted || data.loadError || !data.settings.onboardedAt) return;
    if (data.settings.reminders.postDate) {
      schedulePostDateNudge(
        { title: t('notifications.postDateNudge.title'), body: t('notifications.postDateNudge.body') },
        { ask: false }
      );
    }
    if (data.settings.reminders.weekly) {
      scheduleWeeklyReflection(
        { title: t('notifications.weeklyReflection.title'), body: t('notifications.weeklyReflection.body') },
        { ask: false }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.ready, data.corrupted, data.loadError]);

  const showSplash = !holdElapsed || !data.ready;
  // Checked before Onboarding/Lock: a corrupted load leaves `settings` at its
  // in-memory default, which would otherwise read as "never onboarded" and
  // silently drop the user into a fresh Onboarding flow over a database it
  // can't actually use, instead of surfacing the real problem.
  const showDataError = !showSplash && data.corrupted;
  // A failed load that isn't corruption (busy database, full disk…) — the
  // journal may be perfectly fine, so this only ever offers "try again".
  const showLoadError = !showSplash && !showDataError && data.loadError !== null;
  const showOnboarding = !showSplash && !showDataError && !showLoadError && !data.settings.onboardedAt;
  // The lock is drawn *over* the app rather than instead of it, so the screens
  // underneath — and an entry the user was halfway through — survive locking.
  const showLock = !showSplash && !showDataError && !showLoadError && !showOnboarding && lockEnabled && !sessionUnlocked;

  if (showSplash) {
    return (
      <>
        <StatusBar style="light" />
        <Splash />
      </>
    );
  }

  if (showDataError) {
    return (
      <>
        <StatusBar style="dark" />
        <DataRecovery onRecover={data.recoverFromCorruption} />
      </>
    );
  }

  if (showLoadError && data.loadError) {
    return (
      <>
        <StatusBar style="dark" />
        <AppErrorScreen error={data.loadError} retry={data.retryLoad} />
      </>
    );
  }

  if (showOnboarding) {
    const finishOnboarding = (result: OnboardingResult) => {
      data.saveSettings({ ...result, onboardedAt: new Date().toISOString() });
      // Just created the passcode a moment ago — no need to immediately re-ask for it.
      setSessionUnlocked(true);
    };
    return (
      <>
        <StatusBar style="dark" />
        <Onboarding onComplete={finishOnboarding} onRestore={data.restoreBackup} />
      </>
    );
  }

  // No account and nothing to verify identity against in a fully offline
    // app — there is no safe way to confirm "this is really the owner" other
    // than the code itself. Letting a forgotten code just wave the user
    // through would make the lock a no-op: anyone who picks up the phone
    // could tap the same link. So recovery has to cost the same thing losing
    // the phone would: the journal itself, via the same wipe as Settings'
    // "Reset to empty state" (`resetToEmpty` — drops and re-migrates every
    // table, including `settings`, which is what sends the user back through
    // Onboarding right after).
  const forgotPasscode = async () => {
    await clearPasscode();
    await data.resetToEmpty();
  };
  const hidden = showLock || covered;
  const finishTour = () => {
    data.saveSettings({ tourDoneAt: new Date().toISOString() }).catch(() => {});
  };

  return (
    <AppLockedContext.Provider value={showLock}>
      <StatusBar style={hidden ? 'light' : 'dark'} />
      <View
        style={styles.fill}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={hidden}>
        <TourProvider suspended={hidden} onFinish={finishTour}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: color.surface },
            }}>
            <Stack.Screen name="(tabs)" />
          </Stack>
          <TourAutoStart eligible={data.ready && shouldAutoStartTour(data.settings)} />
        </TourProvider>
      </View>
      {showLock ? (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <Lock
            biometricEnabled={data.settings.privacy.biometric}
            onUnlock={() => setSessionUnlocked(true)}
            onForgotPasscode={forgotPasscode}
          />
        </View>
      ) : covered ? (
        <View style={[StyleSheet.absoluteFill, styles.cover]} />
      ) : null}
    </AppLockedContext.Provider>
  );
}

/** Starts the guided tour once, on Home, the first time the app opens after onboarding. */
function TourAutoStart({ eligible }: { eligible: boolean }) {
  const tour = useTour();
  const pathname = usePathname();
  const startedRef = useRef(false);
  useEffect(() => {
    if (!eligible || startedRef.current || tour.active || pathname !== '/') return;
    const timer = setTimeout(() => {
      startedRef.current = true;
      tour.start();
    }, 700);
    return () => clearTimeout(timer);
  }, [eligible, pathname, tour]);
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { backgroundColor: color.ink },
});

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return <AppErrorScreen error={error} retry={retry} />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
    HankenGrotesk_800ExtraBold,
  });

  useEffect(() => {
    // Hand off to the in-app animated splash once type is ready. Failing to load
    // a font must not leave the user staring at the native splash forever.
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <OrbitDataProvider>
        <RootNavigator />
      </OrbitDataProvider>
    </SafeAreaProvider>
  );
}
