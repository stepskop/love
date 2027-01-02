import { View } from 'react-native';

import { useData } from '../../data/StoreProvider';
import { Amount, Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { Messages } from '../items/Messages';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import { readPlan } from '../plan/plan';
import { LimitCard } from '../taxes/LimitCard';
import { StreamCard } from './StreamCard';
import { Summary } from './Summary';
import { useIncomePage, type IncomePageState } from './useIncomePage';

export function IncomePage() {
  const { wide } = useTheme();
  const page = useIncomePage();
  if (page.loaded && !wide) return <Narrow {...page} />;
  // One page for both. With another one, a click on the navigation is lost when the data comes during it.
  return (
    <Page title="Incomes" beside={page.loaded && <Button label="New income" look="main" onPress={() => page.onOpen({ what: 'stream' })} />}>
      {page.loaded ? <Wide {...page} /> : <Waiting error={page.error} />}
    </Page>
  );
}

function Wide(page: IncomePageState) {
  const styles = useStyles();
  const { streams } = page;
  return (
    <>
      <Messages {...page} />
      <View style={styles.columns}>
        <View style={styles.list}>
          {streams.length === 0 && <Empty />}
          {streams.map((stream) => (
            <StreamCard key={stream.id} stream={stream} {...page} />
          ))}
        </View>
        {streams.length > 0 && (
          <View style={styles.summary}>
            <Summary {...page} />
            <Limit year={page.year} />
          </View>
        )}
      </View>
    </>
  );
}

function Narrow(page: IncomePageState) {
  const { streams, onOpen, totals } = page;
  return (
    <Page title="Incomes">
      <Messages {...page} />
      {streams.length === 0 ? (
        <Empty />
      ) : (
        <>
          <Card>
            <Totals totals={totals} />
          </Card>
          <Limit year={page.year} />
        </>
      )}
      {streams.map((stream) => (
        <StreamCard key={stream.id} stream={stream} {...page} />
      ))}
      <Button label="New income" look="main" wide onPress={() => onOpen({ what: 'stream' })} />
    </Page>
  );
}

function Limit({ year }: Pick<IncomePageState, 'year'>) {
  const { data } = useData(readPlan);
  return data ? <LimitCard data={data} year={year} /> : null;
}

function Totals({ totals }: { totals: IncomePageState['totals'] }) {
  const styles = useStyles();
  return (
    <View style={styles.totals}>
      <View>
        <Text color="inkMuted">Invoiced a year</Text>
        <Amount type="heading" money={{ minor: totals.invoiced, currency: CURRENCY }} />
      </View>
      <View>
        <Text color="inkMuted">Reaches your bank a year</Text>
        <Amount type="heading" money={{ minor: totals.toBank, currency: CURRENCY }} color="profit" />
      </View>
      <Text type="small" color="inkMuted">
        Before postponing
      </Text>
    </View>
  );
}

function Empty() {
  return (
    <Card title="Who pays you?">
      <Text color="inkSoft">Add an income for each client or job. Then add what they pay you, such as monthly pay, a bonus or a deduction.</Text>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  list: { flex: 1, gap: space[20] },
  summary: { width: 360, gap: space[20] },
  totals: { gap: space[12] },
}));
