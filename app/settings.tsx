import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrivateModal } from '../src/ui/PrivateModal';

import { GOALS, type Settings } from '../src/core/model';
import { GOAL_WEIGHT_BLURB } from '../src/core/scoring';
import { useOrbitData } from '../src/data/store';
import { requestCalendarAccess } from '../src/platform/calendar';
import { BackupError, backupSummary, type BackupContents } from '../src/core/backup';
import { checkBackupFile, openBackup, sealBackup } from '../src/data/backupFile';
import { exportDataToFile, shareTextFile } from '../src/platform/exportData';
import { pickTextFile } from '../src/platform/pickFile';
import {
  cancelPostDateNudge,
  cancelWeeklyReflection,
  schedulePostDateNudge,
  scheduleWeeklyReflection,
} from '../src/platform/notifications';
import { clearPasscode, setPasscode } from '../src/platform/passcode';
import { legalUrl, openLegal, type LegalDoc } from '../src/platform/legal';
import { openSupportEmail, SUPPORT_EMAIL } from '../src/platform/support';
import { BackButton } from '../src/ui/BackButton';
import { BackupPasswordSheet } from '../src/ui/BackupPasswordSheet';
import { Card } from '../src/ui/Card';
import { ConfirmSheet } from '../src/ui/ConfirmSheet';
import { ErrorToast } from '../src/ui/ErrorToast';
import { PasscodeSetup } from '../src/ui/PasscodeSetup';
import { Screen } from '../src/ui/Screen';
import { SelectField } from '../src/ui/SelectField';
import { ToggleRow } from '../src/ui/Toggle';
import { color, space, type } from '../src/ui/theme';
import { useTour } from '../src/ui/Tour';
import { useBiometric } from '../src/ui/useBiometric';
import { toDay } from '../src/core/progress';
import { dayLabel } from '../src/core/selectors';


/** Language names are shown in their own language, never translated. */
const LANGUAGE_NAMES: Record<Exclude<Settings['language'], 'system'>, string> = {
  en: 'English',
  de: 'Deutsch',
  ru: 'Русский',
  uk: 'Українська',
};

/**
 * Question toggles, reminders, and the passcode/biometric switches all
 * enforce what they say: reminders schedule/cancel real local notifications
 * (`src/platform/notifications.ts`), the passcode lock actually gates app
 * launch (`app/_layout.tsx`), and "Read my calendar" only grants the
 * permission — the actual pre-fill happens in the log flow's "Import from
 * calendar" (`app/log.tsx`), read-only and on-demand.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const data = useOrbitData();
  const { t, i18n } = useTranslation();
  const goal = GOALS.find((g) => g.id === data.settings.goal);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const biometric = useBiometric();
  const [passcodeModal, setPasscodeModal] = useState<'create' | 'change' | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  // Backup / restore (S7): which password sheet is up, the picked file while
  // its password is asked for, and the decrypted backup awaiting "replace?".
  const [backupSheet, setBackupSheet] = useState<'create' | 'enter' | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [pickedBackup, setPickedBackup] = useState<string | null>(null);
  const [restoreCandidate, setRestoreCandidate] = useState<BackupContents | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [noMailApp, setNoMailApp] = useState(false);
  const [unopenedLink, setUnopenedLink] = useState<string | null>(null);
  const tour = useTour();
  const dismissFailed = useCallback(() => {
    setFailed(false);
    setNoMailApp(false);
    setUnopenedLink(null);
    setBackupNotice(null);
  }, []);

  async function openDoc(doc: LegalDoc) {
    if (!(await openLegal(doc, i18n.language))) setUnopenedLink(legalUrl(doc, i18n.language));
  }

  async function sendFeedback() {
    if (!(await openSupportEmail(t('settings.feedbackEmailSubject')))) setNoMailApp(true);
  }

  /**
   * Every Settings action writes to SQLite, the keystore or the OS (notifications,
   * calendar, share sheet). Any of those can fail; when one does, say so instead
   * of leaving a toggle that looks applied but isn't.
   */
  function guarded<A extends unknown[]>(fn: (...args: A) => Promise<unknown> | unknown) {
    return async (...args: A) => {
      try {
        await fn(...args);
      } catch (e) {
        if (__DEV__) console.error('[settings]', e);
        setFailed(true);
      }
    };
  }


  async function handlePasscodeToggle(enable: boolean) {
    if (enable) {
      setPasscodeModal('create');
      return;
    }
    await clearPasscode();
    await data.saveSettings({ privacy: { ...data.settings.privacy, lock: false, biometric: false } });
  }

  async function handlePasscodeSetupDone(pin: string) {
    await setPasscode(pin);
    if (passcodeModal === 'create') {
      await data.saveSettings({ privacy: { ...data.settings.privacy, lock: true } });
    }
    setPasscodeModal(null);
  }

  async function handlePostDateToggle(enable: boolean) {
    if (enable) {
      const ok = await schedulePostDateNudge({
        title: t('notifications.postDateNudge.title'),
        body: t('notifications.postDateNudge.body'),
      });
      if (!ok) return; // permission denied (or web) — leave the toggle off
    } else {
      await cancelPostDateNudge();
    }
    await data.saveSettings({ reminders: { ...data.settings.reminders, postDate: enable } });
  }

  async function handleWeeklyToggle(enable: boolean) {
    if (enable) {
      const ok = await scheduleWeeklyReflection({
        title: t('notifications.weeklyReflection.title'),
        body: t('notifications.weeklyReflection.body'),
      });
      if (!ok) return;
    } else {
      await cancelWeeklyReflection();
    }
    await data.saveSettings({ reminders: { ...data.settings.reminders, weekly: enable } });
  }

  async function handleCalendarToggle(enable: boolean) {
    if (enable) {
      const granted = await requestCalendarAccess();
      if (!granted) return; // permission denied (or web) — leave the toggle off
    }
    await data.saveSettings({ reminders: { ...data.settings.reminders, calendar: enable } });
  }

  const languageOptions = [
    { value: 'system' as const, label: t('settings.languageSystem') },
    ...(Object.entries(LANGUAGE_NAMES) as [Exclude<Settings['language'], 'system'>, string][]).map(([value, label]) => ({
      value,
      label,
    })),
  ];

  async function handleExport() {
    const payload = {
      exportedAt: new Date().toISOString(),
      people: data.people,
      dates: data.dates,
      settings: data.settings,
    };
    await exportDataToFile(payload, `orbit-export-${today()}.json`);
  }

  function restoreBody(contents: BackupContents): string {
    const s = backupSummary(contents);
    return t('backup.restoreConfirm.body', {
      day: dayLabel(s.createdDay, i18n.language),
      people: t('backup.people', { count: s.people }),
      dates: t('backup.dates', { count: s.dates }),
    });
  }

  function backupErrorText(e: unknown): string {
    const code = e instanceof BackupError ? e.code : 'damaged';
    return t(`backup.error.${code}`);
  }

  function openBackupSheet(mode: 'create' | 'enter') {
    setBackupError(null);
    setBackupBusy(false);
    setBackupSheet(mode);
  }

  async function handleCreateBackup(password: string) {
    setBackupBusy(true);
    try {
      const text = await sealBackup(data.backupContents(), password);
      // Closed first: the share sheet must not open underneath it.
      setBackupSheet(null);
      await shareTextFile(text, `orbit-backup-${today()}.orbit`, 'application/octet-stream');
    } catch {
      setBackupSheet(null);
      setFailed(true);
    } finally {
      setBackupBusy(false);
    }
  }

  async function handlePickBackup() {
    const text = await pickTextFile();
    if (text === null) return;
    try {
      checkBackupFile(text);
    } catch (e) {
      setBackupNotice(backupErrorText(e));
      return;
    }
    setPickedBackup(text);
    openBackupSheet('enter');
  }

  async function handleOpenBackup(password: string) {
    if (pickedBackup === null) return;
    setBackupBusy(true);
    setBackupError(null);
    try {
      const contents = await openBackup(pickedBackup, password);
      setBackupSheet(null);
      setPickedBackup(null);
      setRestoreCandidate(contents);
    } catch (e) {
      setBackupError(backupErrorText(e));
    } finally {
      setBackupBusy(false);
    }
  }

  // Local calendar day — toISOString() is UTC and names the file after tomorrow late in the evening.
  function today() {
    return toDay(new Date());
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <BackButton label={t('nav.home')} onPress={() => router.back()} />
        <Text style={styles.title}>{t('settings.title')}</Text>

        <Text style={styles.sectionLabel}>{t('settings.whatYouTrack')}</Text>
        <Card style={{ marginBottom: space.xl, gap: 0 }}>
          {data.questions.map((q, i, arr) => (
            <ToggleRow
              key={q.id}
              label={t(`question.${q.id}.label`)}
              sub={t(`question.${q.id}.sub`)}
              value={q.enabled}
              onChange={guarded((v: boolean) => data.setQuestionEnabled(q.id, v))}
              last={i === arr.length - 1}
            />
          ))}
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.reminders')}</Text>
        <Card style={{ marginBottom: space.xl, gap: 0 }}>
          <ToggleRow
            label={t('settings.postDateNudge.label')}
            sub={t('settings.postDateNudge.sub')}
            value={data.settings.reminders.postDate}
            onChange={guarded(handlePostDateToggle)}
          />
          <ToggleRow
            label={t('settings.weeklyReflection.label')}
            sub={t('settings.weeklyReflection.sub')}
            value={data.settings.reminders.weekly}
            onChange={guarded(handleWeeklyToggle)}
          />
          <ToggleRow
            label={t('settings.readCalendar.label')}
            sub={t('settings.readCalendar.sub')}
            value={data.settings.reminders.calendar}
            onChange={guarded(handleCalendarToggle)}
            last
          />
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.privacy')}</Text>
        <Card style={{ marginBottom: space.xl, gap: 0 }}>
          <ToggleRow
            label={t('settings.passcodeLock.label')}
            sub={t('settings.passcodeLock.sub')}
            value={data.settings.privacy.lock}
            onChange={guarded(handlePasscodeToggle)}
          />
          <ToggleRow
            label={t('settings.biometric.label', { method: biometric.name })}
            sub={biometric.available ? t('settings.biometric.sub') : t('settings.biometricUnavailable')}
            value={data.settings.privacy.biometric}
            disabled={!data.settings.privacy.lock || !biometric.available}
            onChange={guarded((v: boolean) => data.saveSettings({ privacy: { ...data.settings.privacy, biometric: v } }))}
          />
          <ToggleRow
            label={t('settings.hideNames.label')}
            sub={t('settings.hideNames.sub')}
            value={data.settings.privacy.hideNames}
            onChange={guarded((v: boolean) => data.saveSettings({ privacy: { ...data.settings.privacy, hideNames: v } }))}
            last={!data.settings.privacy.lock}
          />
          {data.settings.privacy.lock ? (
            <Pressable onPress={() => setPasscodeModal('change')} accessibilityRole="button" style={styles.linkItem}>
              <Text style={styles.itemLabel}>{t('settings.changePasscode')}</Text>
            </Pressable>
          ) : null}
        </Card>

        <PrivateModal visible={passcodeModal !== null} animationType="none" onRequestClose={() => setPasscodeModal(null)}>
          <PasscodeSetup onDone={guarded(handlePasscodeSetupDone)} onCancel={() => setPasscodeModal(null)} />
        </PrivateModal>

        <Text style={styles.sectionLabel}>{t('settings.yourIntention')}</Text>
        <Card style={{ marginBottom: space.xl }}>
          <Text style={styles.goalLabel}>{goal ? t(`goal.${goal.id}.label`) : t('goal.open.label')}</Text>
          <Text style={styles.goalSub}>{t(`goalWeightBlurb.${data.settings.goal}`)}</Text>
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.language')}</Text>
        <Card style={{ marginBottom: space.xl, padding: 0 }}>
          <SelectField
            value={data.settings.language}
            options={languageOptions}
            onChange={guarded((language: Settings['language']) => data.saveSettings({ language }))}
            sheetTitle={t('settings.language')}
          />
        </Card>

        <Text style={styles.sectionLabel}>{t('settings.data')}</Text>
        <Card style={{ marginBottom: space.xl, gap: 0 }}>
          <Pressable onPress={() => openBackupSheet('create')} accessibilityRole="button" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.backup')}</Text>
            <Text style={styles.itemSub}>{t('settings.backupSub')}</Text>
          </Pressable>
          <Pressable onPress={guarded(handlePickBackup)} accessibilityRole="button" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.restore')}</Text>
            <Text style={styles.itemSub}>{t('settings.restoreSub')}</Text>
          </Pressable>
          <Pressable onPress={guarded(handleExport)} accessibilityRole="button" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.exportData')}</Text>
            <Text style={styles.itemSub}>{t('settings.exportDataSub')}</Text>
          </Pressable>
          {/* Sample data is only offered on an empty Home; here it can only be taken away. */}
          {data.demoActive ? (
            <Pressable onPress={guarded(data.clearDemo)} accessibilityRole="button" style={[styles.linkItem, styles.divider]}>
              <Text style={styles.itemLabel}>{t('settings.removeSampleData')}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setResetConfirmOpen(true)} accessibilityRole="button" style={styles.linkItem}>
            <Text style={[styles.itemLabel, { color: color.red }]}>{t('settings.resetToEmpty')}</Text>
          </Pressable>
        </Card>

        <ConfirmSheet
          visible={resetConfirmOpen}
          title={t('settings.resetConfirm.title')}
          body={t('settings.resetConfirm.body')}
          cta={t('settings.resetConfirm.cta')}
          onConfirm={() => {
            setResetConfirmOpen(false);
            guarded(data.resetToEmpty)();
          }}
          onCancel={() => setResetConfirmOpen(false)}
        />

        <BackupPasswordSheet
          visible={backupSheet !== null}
          mode={backupSheet ?? 'create'}
          busy={backupBusy}
          error={backupError}
          onSubmit={backupSheet === 'enter' ? handleOpenBackup : handleCreateBackup}
          onCancel={() => {
            setBackupSheet(null);
            setPickedBackup(null);
          }}
        />

        <ConfirmSheet
          visible={restoreCandidate !== null}
          title={t('backup.restoreConfirm.title')}
          body={restoreCandidate ? restoreBody(restoreCandidate) : ''}
          cta={t('backup.restoreConfirm.cta')}
          onConfirm={() => {
            const contents = restoreCandidate;
            setRestoreCandidate(null);
            if (contents) guarded(data.restoreBackup)(contents);
          }}
          onCancel={() => setRestoreCandidate(null)}
        />

        <Text style={styles.sectionLabel}>{t('settings.about')}</Text>
        <Card style={{ marginBottom: space.xl, gap: 0 }}>
          <Pressable onPress={tour.start} accessibilityRole="button" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.howItWorks')}</Text>
            <Text style={styles.itemSub}>{t('settings.howItWorksSub')}</Text>
          </Pressable>
          <View style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.about')}</Text>
            <Text style={styles.itemSub}>{t('settings.version', { version })}</Text>
          </View>
          <Pressable onPress={() => openDoc('privacy')} accessibilityRole="link" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.privacyPolicy')}</Text>
            <Text style={styles.itemSub}>{t('settings.privacyPolicySub')}</Text>
          </Pressable>
          <Pressable onPress={() => openDoc('terms')} accessibilityRole="link" style={[styles.linkItem, styles.divider]}>
            <Text style={styles.itemLabel}>{t('settings.terms')}</Text>
          </Pressable>
          <Pressable onPress={sendFeedback} accessibilityRole="button" style={styles.linkItem}>
            <Text style={styles.itemLabel}>{t('settings.sendFeedback')}</Text>
            <Text style={styles.itemSub}>{t('settings.sendFeedbackSub')}</Text>
            {/* Shown, not just linked: it still works on a phone with no mail app. */}
            <Text style={styles.itemSub} selectable>
              {SUPPORT_EMAIL}
            </Text>
          </Pressable>
        </Card>
      </Screen>
      {/* Outside the scroll view, so it shows wherever the user has scrolled to. */}
      <ErrorToast
        message={
          backupNotice
            ? backupNotice
            : noMailApp
              ? t('common.noMailApp', { email: SUPPORT_EMAIL })
              : unopenedLink
                ? t('common.noBrowser', { url: unopenedLink })
                : failed
                  ? t('common.actionFailed')
                  : null
        }
        onDismiss={dismissFailed}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...type.screenTitle, color: color.ink, marginTop: space.md, marginBottom: space.xl },
  sectionLabel: { ...type.sectionLabel, color: color.faint, marginBottom: space.md },
  goalLabel: { ...type.quote, fontSize: 19, color: color.ink },
  goalSub: { ...type.meta, color: color.faint, marginTop: 3 },
  divider: { borderBottomWidth: 1, borderBottomColor: color.cardBorder },
  linkItem: { paddingVertical: 14 },
  itemLabel: { ...type.label, color: color.ink },
  itemSub: { ...type.metaSm, color: color.faint, marginTop: 2 },
});
