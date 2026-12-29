import { router } from 'expo-router';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Messages } from '../items/Messages';
import { Page } from '../navigation/Page';
import type { PlanData } from '../plan/plan';
import { useSpending } from '../spending/SpendingProvider';
import { ComingUpCard, LimitCard, PortfolioCard } from './Cards';
import { FreeMoney } from './FreeMoney';
import { OnceCard, Period } from './Period';
import { periodName, spanName } from './overview';
import { useOverview } from './useOverview';

export function OverviewPage() {
  const { data, error } = useSpending();
  const { now, error: unknown } = useApps();
  // Without the exchange rate, free money would jump a moment later.
  const waiting = !data || (data.autoInvest && !now && unknown === undefined);
  if (!waiting && !isEmpty(data)) return <Filled data={data} />;
  // The same page for both. With another one, a click on the navigation is lost when the data comes during it.
  return (
    <Page title="Overview">
      {waiting ? <Text role="status">{error ?? 'Opening your data…'}</Text> : <Empty />}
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

function Filled({ data }: { data: PlanData }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const page = useOverview(data);
  if (!wide) {
    return (
      <Page title={page.period ? periodName(page.period.period, page.year, page.overview.shown) : spanName(page.span)}>
        <Messages {...page} />
        <FreeMoney {...page} />
        <OnceCard {...page} />
        <LimitCard {...page} />
        <ComingUpCard {...page} />
        <PortfolioCard {...page} />
      </Page>
    );
  }
  return (
    <Page>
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
        <LimitCard {...page} />
        <ComingUpCard {...page} />
        <PortfolioCard {...page} />
      </View>
    </Page>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', gap: space[20] },
  fill: { flex: 1 },
  side: { width: 340 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
}));
