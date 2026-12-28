import { Stack } from 'expo-router';

import { useStackOptions } from '../../features/navigation/stack';
import { SpendingProvider } from '../../features/spending/SpendingProvider';

/** So that a form opened directly still has the list to go back to. */
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  return (
    <SpendingProvider>
      <Stack screenOptions={useStackOptions()}>
        <Stack.Screen name="index" />
        <Stack.Screen name="[item]" />
      </Stack>
    </SpendingProvider>
  );
}
