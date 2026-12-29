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
  if (!data || (data.autoInvest && !now && unknown === undefined)) {
    return (
      <Page title="Overview">
        <Text role="status">{error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  const empty = data.spending.length === 0 && data.streams.every(({ items }) => items.length === 0);
  return empty ? <Empty /> : <Filled data={data} />;
}

function Empty() {
  const styles = useStyles();
  return (
    <Page title="Overview">
      <Card title="How much free money will you have?">
        <Text color="inkMuted">Add what you earn and spend. Love then shows what is left every month.</Text>
        <View style={styles.buttons}>
          <Button label="Add income" look="main" onPress={() => router.navigate('/income')} />
          <Button label="Add expenses" onPress={() => router.navigate('/expenses')} />
        </View>
      </Card>
    </Page>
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
