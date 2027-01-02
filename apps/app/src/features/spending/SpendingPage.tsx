import { Messages } from '../items/Messages';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import { MonthsCard } from './MonthsCard';
import { PlanPart } from './PlanPart';
import { useSpendingPage } from './useSpendingPage';

/** The months with the one-time expenses on top, and the plan of regular ones under them. The same on all widths, only the groups are beside each other on a wide one. */
export function SpendingPage() {
  const page = useSpendingPage();
  return (
    <Page title="Expenses">
      {page.loaded ? (
        <>
          <Messages {...page} />
          <MonthsCard {...page} />
          <PlanPart {...page} />
        </>
      ) : (
        <Waiting error={page.error} />
      )}
    </Page>
  );
}
