import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '../../ui';

/** For a form, which is over its list and moves by itself. */
export const OVER_LIST = { presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } } as const;

/** Screens that open from another one. On the phone they slide in from the right. */
export function useStackOptions(): ComponentProps<typeof Stack>['screenOptions'] {
  const { wide } = useTheme();
  const calm = useReducedMotion();
  return { headerShown: false, animation: wide || calm ? 'none' : 'slide_from_right' };
}
