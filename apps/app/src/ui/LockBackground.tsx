import { Image, StyleSheet } from 'react-native';

import { useTheme } from './theme';

/**
 * A blurred Overview with made-up numbers, the same for everyone. It is a picture, so nothing real can
 * be seen, and it is there at once when the phone takes its own picture for the list of open apps.
 */
const PICTURES = { light: require('../../assets/lock-light.png'), dark: require('../../assets/lock-dark.png') };

export function LockBackground() {
  const { mode, colors } = useTheme();
  return <Image source={PICTURES[mode]} resizeMode="cover" fadeDuration={0} aria-hidden style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', backgroundColor: colors.page }]} />;
}
