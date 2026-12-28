import { Stack } from 'expo-router';

import { OVER_LIST, useStackOptions } from '../../features/navigation/stack';
import { TaxesProvider } from '../../features/taxes/TaxesProvider';

/** So that a screen opened directly still has the first one to go back to. */
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  return (
    <TaxesProvider>
      <Stack screenOptions={useStackOptions()}>
        <Stack.Screen name="index" />
        <Stack.Screen name="[item]" options={OVER_LIST} />
        <Stack.Screen name="presets/index" />
        <Stack.Screen name="presets/[preset]" />
      </Stack>
    </TaxesProvider>
  );
}
