import { Platform } from 'react-native';

/**
 * Writes `payload` to a JSON file and hands it to the OS share sheet — the
 * only way data ever leaves the device, and only when the user asks for it.
 * Web has no share sheet, so it triggers a normal browser download instead.
 */
export async function exportDataToFile(payload: unknown, filename: string): Promise<void> {
  await shareTextFile(JSON.stringify(payload, null, 2), filename, 'application/json');
}

/**
 * Hands a text file to the share sheet (save to Files/Drive, send to
 * yourself…) and removes the temporary copy afterwards; downloads it on web.
 */
export async function shareTextFile(json: string, filename: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');

  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(json);

  // The plain export holds every name and note in plain text, so the file
  // lives only as long as the share sheet needs it — never left behind in
  // the app's cache. (A backup is encrypted, but gets the same treatment.)
  try {
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: filename });
    }
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // Best effort: the OS clears the cache directory on its own eventually.
    }
  }
}
