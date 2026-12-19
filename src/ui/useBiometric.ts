import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getBiometricInfo, type BiometricInfo } from '../platform/biometrics';

/** Whether biometric unlock can be used here, and its name as this device's owner knows it ("Face ID", "Fingerprint"…). */
export function useBiometric(): BiometricInfo & { name: string } {
  const { t } = useTranslation();
  const [info, setInfo] = useState<BiometricInfo>({ available: false, method: 'generic' });
  useEffect(() => {
    let live = true;
    getBiometricInfo().then((i) => live && setInfo(i));
    return () => {
      live = false;
    };
  }, []);
  return { ...info, name: t(`biometric.method.${info.method}`) };
}
