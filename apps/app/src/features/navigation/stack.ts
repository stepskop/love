import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '../../ui';

/** Forms and other screens that open from a list. On the phone they slide in from the right. */
export function useStackOptions(): ComponentProps<typeof Stack>['screenOptions'] {
  const { wide } = useTheme();
  const calm = useReducedMotion();
  return { headerShown: false, animation: wide || calm ? 'none' : 'slide_from_right' };
}
