import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { BackupError, type BackupContents } from '../core/backup';
import { checkBackupFile, openBackup } from '../data/backupFile';
import { pickTextFile } from '../platform/pickFile';

/**
 * Picking a backup file and opening it with its password (S7, U11), shared by
 * Settings and onboarding. Hands the decrypted contents to `onOpened`; what
 * happens next — a "replace this journal?" confirmation, or a straight
 * restore on a fresh install — is the caller's business.
 */
export function useOpenBackup(onOpened: (contents: BackupContents) => void) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The file isn't something we can open at all ("not a backup", "too new"). */
  const [notice, setNotice] = useState<string | null>(null);

  const errorText = (e: unknown) => t(`backup.error.${e instanceof BackupError ? e.code : 'damaged'}`);

  /** Opens the system file picker. Throws only if the picker itself fails. */
  async function start() {
    setNotice(null);
    const text = await pickTextFile();
    if (text === null) return;
    try {
      checkBackupFile(text);
    } catch (e) {
      setNotice(errorText(e));
      return;
    }
    setError(null);
    setBusy(false);
    setPicked(text);
  }

  async function submit(password: string) {
    if (picked === null) return;
    setBusy(true);
    setError(null);
    try {
      await afterPaint();
      const contents = await openBackup(picked, password);
      setPicked(null);
      onOpened(contents);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    start,
    notice,
    clearNotice: () => setNotice(null),
    /** Props for a `BackupPasswordSheet` in 'enter' mode. */
    sheet: {
      visible: picked !== null,
      mode: 'enter' as const,
      busy,
      error,
      onSubmit: (password: string) => void submit(password),
      onCancel: () => setPicked(null),
    },
  };
}

/**
 * Waits until the "busy" state is on screen. scrypt then holds the JS thread
 * for several seconds on Hermes (U11); started straight away, it can run
 * before React has drawn the spinner, and the sheet looks frozen. A plain
 * timer, not requestAnimationFrame: frames stop while the app is in the
 * background (or the tab hidden), and the restore would wait for them.
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 80));
}
