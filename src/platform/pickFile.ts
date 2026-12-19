import { Platform } from 'react-native';

/**
 * Lets the user pick a file (Files, Drive, Downloads…) and returns its text,
 * or null if they backed out. Used to restore a backup (S7). Any type is
 * allowed: a `.orbit` file has no registered MIME type, and the contents are
 * checked after reading anyway.
 */
export async function pickTextFile(): Promise<string | null> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];

  if (Platform.OS === 'web') {
    // The picker hands web a File, read directly — app code makes no network
    // calls at all, not even to a blob: URL (store/__tests__/privacyGuard).
    if (!asset.file) throw new Error('pickTextFile: no file on web');
    return asset.file.text();
  }

  const { File } = await import('expo-file-system');
  const file = new File(asset.uri);
  try {
    return await file.text();
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // The picker's cache copy; the OS clears the cache directory eventually.
    }
  }
}
