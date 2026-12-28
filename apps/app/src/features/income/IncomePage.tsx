import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { Messages } from '../items/Messages';
import type { Param } from '../items/useForms';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { StreamCard } from './StreamCard';
import { Summary } from './Summary';
import { useIncomePage, type IncomePageState } from './useIncomePage';

/** `param` is the part of the address that says what is open. */
export function IncomePage({ param }: { param: Param }) {
  const address = useLocalSearchParams<{ open?: string; item?: string }>()[param];
  const { wide } = useTheme();
  const page = useIncomePage(address, param);
  if (!page.loaded) {
    return (
      <Page title="Income">
        <Text role="status">{page.error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  return wide ? <Wide {...page} /> : <Narrow {...page} />;
}

/** The form opens in the list, in the place of its line. */
function Wide(page: IncomePageState) {
  const styles = useStyles();
  const { streams, form, alone, onOpen } = page;
  return (
    <Page title="Income streams" beside={<Button label="New stream" look="main" onPress={() => onOpen({ what: 'stream' })} />}>
      <Messages {...page} />
      <View style={styles.columns}>
        <View style={styles.list}>
          {alone && <View style={styles.alone}>{form?.content}</View>}
          {streams.length === 0 && !alone && <Empty />}
          {streams.map((stream) => (
            <StreamCard key={stream.id} stream={stream} {...page} />
          ))}
        </View>
        {streams.length > 0 && (
          <View style={styles.summary}>
            <Summary {...page} />
          </View>
        )}
      </View>
    </Page>
  );
}

function Narrow(page: IncomePageState) {
  const { streams, form, onOpen, totals, close } = page;
  if (form) {
    return (
      <Page title={form.title} above={<BackLink label="Income" onPress={close} />}>
        {form.content}
      </Page>
    );
  }
  return (
    <Page title="Income">
      <Messages {...page} />
      {streams.length === 0 ? (
        <Empty />
      ) : (
        <Card>
          <Totals totals={totals} />
        </Card>
      )}
      {streams.map((stream) => (
        <StreamCard key={stream.id} stream={stream} {...page} />
      ))}
      <Button label="New stream" look="main" wide onPress={() => onOpen({ what: 'stream' })} />
    </Page>
  );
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
      <Text color="inkSoft">Add a stream for each client or job. Then add what they pay you, such as monthly pay, a bonus or a deduction.</Text>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  // The form has space around it for a list. The page has its own.
  alone: { marginVertical: -space[8] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  list: { flex: 1, gap: space[20] },
  summary: { width: 360 },
  totals: { gap: space[12] },
}));
