import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme';

/** Computers have a plain page. */
export function LockBackground() {
  const { colors } = useTheme();
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.page }]} />;
}
