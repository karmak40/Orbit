import { createContext, useContext } from 'react';
import { Modal, type ModalProps } from 'react-native';

/**
 * True while the passcode lock is up (S11). Provided by `app/_layout.tsx`.
 *
 * The lock screen is a view in the app's main window, but every RN `Modal`
 * is a window of its own on Android (a Dialog) and always sits above it — so a
 * sheet left open when the app re-locked stayed on top of the lock, readable
 * and usable without the PIN.
 */
export const AppLockedContext = createContext(false);

/**
 * The only `Modal` screens should use: hidden while the app is locked, back
 * as it was once unlocked. Only the native window goes away — the component
 * that owns the sheet stays mounted, so whatever was typed into it survives.
 */
export function PrivateModal({ visible, ...props }: ModalProps) {
  const locked = useContext(AppLockedContext);
  return <Modal {...props} visible={!!visible && !locked} />;
}
