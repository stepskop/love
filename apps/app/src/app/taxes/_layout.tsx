import { Stack } from 'expo-router';

import { TaxesProvider } from '../../features/taxes/TaxesProvider';

/** So that a screen opened directly still has the first one to go back to. */
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  return (
    <TaxesProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="presets/index" />
        <Stack.Screen name="presets/[preset]" />
        <Stack.Screen name="setups/index" />
        <Stack.Screen name="setups/[item]" />
      </Stack>
    </TaxesProvider>
  );
}
