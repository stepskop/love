import { Stack } from 'expo-router';

import { InvoicesProvider } from '../../features/invoices/InvoicesProvider';
import { OVER_LIST, useStackOptions } from '../../features/navigation/stack';

/** So that a form opened directly still has the list to go back to. */
export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  return (
    <InvoicesProvider>
      <Stack screenOptions={useStackOptions()}>
        <Stack.Screen name="index" />
        <Stack.Screen name="[item]" options={OVER_LIST} />
      </Stack>
    </InvoicesProvider>
  );
}
