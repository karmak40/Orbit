/** Face ID / fingerprint unlock — always a shortcut to the passcode, never a replacement for it. */
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

/**
 * What to call the unlock method on this device. Apple's names only on iOS;
 * on Android the same hardware is "fingerprint" / "face unlock", and a phone
 * offering several gets the neutral "biometrics". Keys under `biometric.method`
 * in the locales.
 */
export type BiometricMethod = 'faceId' | 'touchId' | 'opticId' | 'face' | 'fingerprint' | 'iris' | 'generic';

const { FINGERPRINT, FACIAL_RECOGNITION, IRIS } = LocalAuthentication.AuthenticationType;

export function biometricMethod(types: readonly number[], os: string): BiometricMethod {
  const has = (t: number) => types.includes(t);
  if (os === 'ios') {
    if (has(FACIAL_RECOGNITION)) return 'faceId';
    if (has(FINGERPRINT)) return 'touchId';
    if (has(IRIS)) return 'opticId';
    return 'generic';
  }
  if (types.length !== 1) return 'generic';
  if (has(FINGERPRINT)) return 'fingerprint';
  if (has(FACIAL_RECOGNITION)) return 'face';
  if (has(IRIS)) return 'iris';
  return 'generic';
}

export type BiometricInfo = { available: boolean; method: BiometricMethod };

export async function getBiometricInfo(): Promise<BiometricInfo> {
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { available: hasHardware && isEnrolled, method: biometricMethod(types, Platform.OS) };
  } catch {
    return { available: false, method: 'generic' };
  }
}

/**
 * `disableDeviceFallback` keeps a failed/cancelled prompt from handing off to
 * the OS's own device-passcode screen — Orbit's own keypad (already rendered
 * behind this call) is the only fallback, so there's one passcode to reason
 * about, not two.
 */
export async function authenticateWithBiometrics(promptMessage: string): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      disableDeviceFallback: true,
    });
    return result.success;
  } catch {
    return false;
  }
}
