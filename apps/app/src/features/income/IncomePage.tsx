import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { CURRENCY } from './income';
import type { Param } from './open';
import { StreamCard } from './StreamCard';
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

function Wide(page: IncomePageState) {
  const styles = useStyles();
  const { streams, form, year, open, onOpen, totals } = page;
  return (
    <Page title="Income streams" beside={streams.length > 0 && <Totals totals={totals} />}>
      <Messages {...page} />
      <View style={styles.columns}>
        <View style={styles.list}>
          {streams.length === 0 && <Empty />}
          {streams.map((stream) => (
            <StreamCard key={stream.id} stream={stream} year={year} open={open} onOpen={onOpen} />
          ))}
          <Button label="New stream" look="main" wide onPress={() => onOpen({ what: 'stream' })} />
        </View>
        <View style={styles.form}>{form?.content}</View>
      </View>
    </Page>
  );
}

function Narrow(page: IncomePageState) {
  const { streams, form, year, onOpen, totals, close } = page;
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
        <StreamCard key={stream.id} stream={stream} year={year} onOpen={onOpen} />
      ))}
      <Button label="New stream" look="main" wide onPress={() => onOpen({ what: 'stream' })} />
    </Page>
  );
}

function Totals({ totals }: { totals: IncomePageState['totals'] }) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!totals.value) {
    return (
      <Text role="alert" color="loss">
        The totals can’t be worked out. {totals.problem.message}
      </Text>
    );
  }
  const suffix = wide ? ', before postponing' : ' a year';
  return (
    <View style={styles.totals}>
      <View>
        <Text color="inkSoft">Invoiced{suffix}</Text>
        <Amount type="amount" money={{ minor: totals.value.invoiced, currency: CURRENCY }} />
      </View>
      <View>
        <Text color="inkSoft">Reaches your bank{suffix}</Text>
        <Amount type="amount" money={{ minor: totals.value.toBank, currency: CURRENCY }} color="profit" />
      </View>
      {!wide && (
        <Text type="small" color="inkSoft">
          Before postponing
        </Text>
      )}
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

function Messages({ error, problem, removed, undo }: IncomePageState) {
  const styles = useStyles();
  return (
    <>
      {(problem ?? error) !== undefined && (
        <Text role="alert" color="loss">
          {problem ?? error}
        </Text>
      )}
      {removed && (
        <View style={styles.removed}>
          <Text role="status">{removed.name} was removed.</Text>
          <Button label="Undo" look="text" onPress={() => void undo()} />
        </View>
      )}
    </>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  list: { width: 400, flexShrink: 1, gap: space[20] },
  form: { flex: 1.2 },
  totals: { flexDirection: wide ? 'row' : 'column', gap: wide ? space[32] : space[12] },
  removed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
