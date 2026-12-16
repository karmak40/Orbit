import { biometricMethod } from '../biometrics';

const FINGERPRINT = 1;
const FACE = 2;
const IRIS = 3;

describe('biometricMethod', () => {
  it("uses Apple's names on iOS", () => {
    expect(biometricMethod([FACE], 'ios')).toBe('faceId');
    expect(biometricMethod([FINGERPRINT], 'ios')).toBe('touchId');
    expect(biometricMethod([IRIS], 'ios')).toBe('opticId');
  });

  it('never says Face ID on Android', () => {
    expect(biometricMethod([FINGERPRINT], 'android')).toBe('fingerprint');
    expect(biometricMethod([FACE], 'android')).toBe('face');
    expect(biometricMethod([IRIS], 'android')).toBe('iris');
  });

  it('is neutral when Android offers several methods, or none is known', () => {
    expect(biometricMethod([FINGERPRINT, FACE], 'android')).toBe('generic');
    expect(biometricMethod([], 'android')).toBe('generic');
    expect(biometricMethod([], 'ios')).toBe('generic');
    expect(biometricMethod([FACE], 'web')).toBe('face');
  });
});
