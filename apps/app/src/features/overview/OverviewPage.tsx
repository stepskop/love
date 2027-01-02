import { useState } from 'react';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { makeStyles, space, useTheme } from '../../ui';
import { Messages } from '../items/Messages';
import { Page, PageTitle } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import type { PlanData } from '../plan/plan';
import { useSpending } from '../spending/SpendingProvider';
import { PortfolioCard } from './PortfolioCard';
import { FreeMoney } from './FreeMoney';
import { OnceCard } from './OnceCard';
import { Period } from './Period';
import { SavingsCard } from '../savings/SavingsCard';
import { periodName, spanName } from './overview';
import { FirstStart } from './FirstStart';
import { allDone, canShow, stepsOf } from './steps';
import { useOverview, type OverviewState } from './useOverview';

export function OverviewPage() {
  const { data, error, now: month } = useSpending();
  const { now, error: unknown } = useApps();
  // Without the exchange rate, free money would jump a moment later.
  const waiting = !data || (data.autoInvest && !now && unknown === undefined);
  const { wide } = useTheme();
  const [starting, setStarting] = useState(false);
  const steps = data && stepsOf(data);
  // Once the first start is shown, it stays until all of it is done, or the person goes on.
  if (steps && !canShow(steps) && !starting) setStarting(true);
  if (steps && allDone(steps) && starting) setStarting(false);
  const filled = !waiting && steps !== undefined && canShow(steps) && !starting;
  if (filled && !wide) return <Narrow data={data} />;
  // One page for all of them. With another one, a click on the navigation is lost when the data comes during it.
  return (
    <Page title={filled ? undefined : 'Overview'} tall={!waiting && !filled}>
      {waiting ? <Waiting error={error} /> : filled ? <Wide data={data} /> : <FirstStart data={data} now={month} onDone={() => setStarting(false)} />}
    </Page>
  );
}

/** The chosen month or year. */
const titleOf = ({ period, year, overview, span }: OverviewState) => (period ? periodName(period.period, year, overview.shown) : spanName(span));

function Narrow({ data }: { data: PlanData }) {
  const page = useOverview(data);
  return (
    <Page title={titleOf(page)}>
      <Messages {...page} />
      <FreeMoney {...page} />
      <OnceCard {...page} />
      <PortfolioCard {...page} />
      <SavingsCard {...page} />
    </Page>
  );
}

function Wide({ data }: { data: PlanData }) {
  const styles = useStyles();
  const page = useOverview(data);
  return (
    <>
      <PageTitle title={titleOf(page)} />
      <Messages {...page} />
      <View style={styles.row}>
        <View style={styles.fill}>
          <FreeMoney {...page} />
        </View>
        {page.period && (
          <View style={styles.side}>
            <Period {...page} />
          </View>
        )}
      </View>
      <View style={styles.row}>
        {page.period && (
          <View style={styles.most}>
            <OnceCard {...page} />
          </View>
        )}
        {page.portfolio && (
          <View style={styles.fill}>
            <PortfolioCard {...page} />
          </View>
        )}
      </View>
      <SavingsCard {...page} />
    </>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: space[20] },
  fill: { flex: 1 },
  /** Two thirds, beside one that is `fill`. */
  most: { flex: 2 },
  side: { width: 340 },
}));
