import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MIN_BACKUP_PASSWORD } from '../core/backup';
import { GhostButton, PrimaryButton } from './Button';
import { PrivateModal } from './PrivateModal';
import { color, radius, space, type } from './theme';

export type BackupPasswordSheetProps = {
  visible: boolean;
  /** `create`: choose a password for a new backup (typed twice). `enter`: unlock one to restore. */
  mode: 'create' | 'enter';
  /** Deriving the key takes a moment on a phone — the sheet shows it's working and can't be resubmitted. */
  busy: boolean;
  /** Shown under the fields, e.g. "That password doesn't open this backup." */
  error: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
};

/**
 * Password for a backup file (S7). There's no recovery: the password never
 * leaves the phone and isn't stored, so the sheet says that before a backup
 * is made — a forgotten password means an unreadable file.
 */
export function BackupPasswordSheet({ visible, mode, busy, error, onSubmit, onCancel }: BackupPasswordSheetProps) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');

  useEffect(() => {
    if (visible) {
      setPassword('');
      setRepeat('');
    }
  }, [visible]);

  const tooShort = mode === 'create' && password.length > 0 && password.length < MIN_BACKUP_PASSWORD;
  const mismatch = mode === 'create' && repeat.length > 0 && repeat !== password;
  const ready =
    mode === 'create' ? password.length >= MIN_BACKUP_PASSWORD && repeat === password : password.length > 0;
  const hint = tooShort
    ? t('backup.tooShort', { count: MIN_BACKUP_PASSWORD })
    : mismatch
      ? t('backup.mismatch')
      : error;

  const submit = () => {
    if (ready && !busy) onSubmit(password);
  };

  return (
    <PrivateModal visible={visible} animationType="none" transparent onRequestClose={busy ? () => {} : onCancel}>
      {/* 'padding' on Android too: the app is edge-to-edge (SDK 54), so the
          modal's window no longer shrinks for the keyboard — without this the
          second field and the button sit under it. */}
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <Text style={styles.title}>{mode === 'create' ? t('backup.createTitle') : t('backup.enterTitle')}</Text>
          <Text style={styles.body}>{mode === 'create' ? t('backup.createBody') : t('backup.enterBody')}</Text>

          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t('backup.passwordPlaceholder')}
            placeholderTextColor={color.faint}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            textContentType={mode === 'create' ? 'newPassword' : 'password'}
            editable={!busy}
            accessibilityLabel={t('backup.passwordPlaceholder')}
            onSubmitEditing={mode === 'enter' ? submit : undefined}
            style={styles.input}
          />
          {mode === 'create' ? (
            <TextInput
              value={repeat}
              onChangeText={setRepeat}
              placeholder={t('backup.repeatPlaceholder')}
              placeholderTextColor={color.faint}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!busy}
              accessibilityLabel={t('backup.repeatPlaceholder')}
              onSubmitEditing={submit}
              style={styles.input}
            />
          ) : null}

          <Text style={[styles.hint, hint === error && error ? styles.hintError : null]} accessibilityLiveRegion="polite">
            {hint ?? ' '}
          </Text>

          {busy ? (
            <View style={styles.busy} accessibilityLiveRegion="polite">
              <View style={styles.busyRow}>
                <ActivityIndicator color={color.ink} />
                <Text style={styles.busyLabel}>{mode === 'create' ? t('backup.sealing') : t('backup.opening')}</Text>
              </View>
              {/* scrypt in JS on Hermes: seconds on a fast phone, more on a budget one (U11). */}
              <Text style={styles.busyHint}>{t('backup.slowHint')}</Text>
            </View>
          ) : (
            <View style={{ gap: space.sm }}>
              <PrimaryButton
                label={mode === 'create' ? t('backup.createCta') : t('backup.enterCta')}
                onPress={submit}
                disabled={!ready}
              />
              <GhostButton label={t('common.cancel')} onPress={onCancel} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </PrivateModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: color.backdrop, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: color.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  grabber: { width: 38, height: 4, borderRadius: radius.pill, backgroundColor: color.cardBorderStrong, alignSelf: 'center', marginBottom: space.xl },
  title: { ...type.title, fontSize: 24, color: color.ink, marginBottom: space.sm },
  body: { ...type.bodySm, color: color.textSoft, marginBottom: space.lg },
  input: {
    backgroundColor: color.card,
    borderWidth: 1.5,
    borderColor: color.cardBorderStrong,
    borderRadius: radius.md,
    padding: 15,
    ...type.rowTitleLg,
    color: color.ink,
    marginBottom: space.sm,
  },
  hint: { ...type.metaSm, color: color.textSoft, minHeight: 20, marginBottom: space.md },
  hintError: { color: color.red },
  busy: { alignItems: 'center', gap: space.xs, paddingVertical: 14 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  busyLabel: { ...type.bodySm, color: color.textSoft },
  busyHint: { ...type.bodySm, color: color.faint, textAlign: 'center' },
});
