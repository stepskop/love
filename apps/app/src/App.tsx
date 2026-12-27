import { StatusBar } from 'expo-status-bar';

import { IncomeTest } from './features/income/IncomeTest';

export function App() {
  return (
    <>
      <StatusBar style="dark" />
      <IncomeTest />
    </>
  );
}
