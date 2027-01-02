import { router } from 'expo-router';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Messages } from '../items/Messages';
import { Page, PageTitle } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import type { PlanData } from '../plan/plan';
import { useSpending } from '../spending/SpendingProvider';
import { PortfolioCard } from './PortfolioCard';
import { FreeMoney } from './FreeMoney';
import { OnceCard } from './OnceCard';
import { Period } from './Period';
import { periodName, spanName } from './overview';
import { useOverview, type OverviewState } from './useOverview';

export function OverviewPage() {
  const { data, error } = useSpending();
  const { now, error: unknown } = useApps();
  // Without the exchange rate, free money would jump a moment later.
  const waiting = !data || (data.autoInvest && !now && unknown === undefined);
  const { wide } = useTheme();
  const filled = !waiting && !isEmpty(data);
  if (filled && !wide) return <Narrow data={data} />;
  // One page for all of them. With another one, a click on the navigation is lost when the data comes during it.
  return (
    <Page title={filled ? undefined : 'Overview'}>
      {waiting ? <Waiting error={error} /> : filled ? <Wide data={data} /> : <Empty />}
    </Page>
  );
}

const isEmpty = ({ spending, streams }: PlanData) => spending.length === 0 && streams.every(({ items }) => items.length === 0);

function Empty() {
  const styles = useStyles();
  return (
    <Card title="How much free money will you have?">
      <Text color="inkMuted">Add what you earn and spend. Love then shows what is left every month.</Text>
      <View style={styles.buttons}>
        <Button label="Add income" look="main" onPress={() => router.navigate('/income')} />
        <Button label="Add expenses" onPress={() => router.navigate('/expenses')} />
      </View>
    </Card>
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
    </>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: space[20] },
  fill: { flex: 1 },
  /** Two thirds, beside one that is `fill`. */
  most: { flex: 2 },
  side: { width: 340 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
}));
