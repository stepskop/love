import { OverviewPage } from '../features/overview/OverviewPage';
import { SpendingProvider } from '../features/spending/SpendingProvider';

/** One-time expenses are edited here too. */
export default function Overview() {
  return (
    <SpendingProvider>
      <OverviewPage />
    </SpendingProvider>
  );
}
