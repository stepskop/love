import { AuthenticationType, authenticateAsync, getEnrolledLevelAsync, isEnrolledAsync, SecurityLevel, supportedAuthenticationTypesAsync, type LocalAuthenticationError } from 'expo-local-authentication';
import { Platform } from 'react-native';

import type { Owner, System } from './lock';

const CANNOT_ASK: LocalAuthenticationError[] = ['not_enrolled', 'not_available', 'passcode_not_set'];
const system: System = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' && Platform.isPad ? 'ipad' : 'iphone';

/** Face ID, Touch ID or the fingerprint of a phone, and its passcode. */
export const owner: Owner = {
  system,
  async look() {
    const [level, enrolled, types] = await Promise.all([getEnrolledLevelAsync(), isEnrolledAsync(), supportedAuthenticationTypesAsync()]);
    const face = types.includes(AuthenticationType.FACIAL_RECOGNITION) || types.includes(AuthenticationType.IRIS);
    const touch = types.includes(AuthenticationType.FINGERPRINT);
    return { biometrics: !enrolled ? undefined : face && touch ? 'both' : face ? 'face' : touch ? 'touch' : undefined, code: level !== SecurityLevel.NONE };
  },
  async ask(reason, onlyBiometrics) {
    // Without a label, the iPhone doesn't offer "Enter password", which would do nothing here.
    const answer = await authenticateAsync({ promptMessage: reason, disableDeviceFallback: onlyBiometrics, requireConfirmation: false, cancelLabel: 'Cancel', ...(onlyBiometrics && { fallbackLabel: '' }) });
    if (answer.success) return 'yes';
    return CANNOT_ASK.includes(answer.error) ? 'unavailable' : 'no';
  },
};
