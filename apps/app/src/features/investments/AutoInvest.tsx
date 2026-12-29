import type { Portfolio } from '@love/connections';
import { averageReturn, formatMoney, LONG_TERM_GROWTH, projectionOf, SETTINGS_ID, type AutoInvest, type Edit } from '@love/core';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { useData, useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { Amount, Button, Card, ListRow, makeStyles, radius, Saved, space, Text, useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { monthName } from '../items/items';
import { Messages } from '../items/Messages';
import { useRemoval } from '../items/useRemoval';
import { AutoInvestForm } from './AutoInvestForm';
import { GrowthChart, Key } from './GrowthChart';
import { dateName, inThousands, monthOfDate, rateText, readAutoInvest, roundedUp, statusText } from './investments';
import { OverrideList } from './OverrideList';
import { firstCounted } from './overrides';
import { returnsNote, withReturns } from './returns';

const toEdit = (autoInvest: AutoInvest): Edit => ({ kind: 'settings', id: SETTINGS_ID, fields: { autoInvest } });

const range = `${rateText(LONG_TERM_GROWTH.low)} to ${rateText(LONG_TERM_GROWTH.high)}`;

/** What the person invests every month, and where that could lead. */
export function AutoInvestCards({ portfolio }: { portfolio: Portfolio }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const store = useStore();
  const { now } = useApps();
  const { leave, showSaved } = useFormsContext();
  const { data, error } = useData(readAutoInvest);
  const [open, setOpen] = useState(false);
  const { removeWith, forget, ...messages } = useRemoval();
  if (!data) return error === undefined ? null : <Text role="alert" color="loss">{error}</Text>;

  // Its amounts would mean something else in another currency.
  const plan = data.plan?.currency === portfolio.currency ? withReturns(data.plan, now?.returns) : undefined;
  const first = firstCounted(data.start, today());
  const edit = () => leave(() => setOpen(true));
  const save = async (autoInvest: AutoInvest) => {
    await store.save([toEdit(autoInvest)]);
    // Everything of AutoInvest is one value, so undoing would undo this too.
    forget();
  };
  const form = open && (
    <AutoInvestForm
      plan={plan}
      portfolio={portfolio}
      first={first}
      onSave={async (autoInvest) => {
        await save(autoInvest);
        showSaved('autoInvest');
      }}
      onClose={() => setOpen(false)}
    />
  );
  if (!plan) {
    return (
      <Card title="AutoInvest">
        <Text color="inkSoft">
          Add what you invest every month and your goal, to see where it could lead. Trading 212 doesn’t share its AutoInvest settings, so you type them in.
          {data.plan && ` What you had is in ${data.plan.currency}, and your account is in ${portfolio.currency}.`}
        </Text>
        <Button label="Set up AutoInvest" look="main" onPress={edit} />
        {form}
      </Card>
    );
  }
  const overrides = (
    <OverrideList plan={plan} first={first} value={portfolio.value} onSave={save} onRemove={(name, next) => removeWith(name, [toEdit(next)], [toEdit(plan)])} />
  );
  if (!wide) {
    return (
      <>
        <Messages {...messages} />
        <Card>
          <Growth plan={plan} portfolio={portfolio} />
        </Card>
        <Card>
          <Plan plan={plan} onEdit={edit} />
          {overrides}
        </Card>
        {form}
      </>
    );
  }
  return (
    <>
      <Messages {...messages} />
      <Card>
        <View style={styles.columns}>
          <View style={styles.plan}>
            <Plan plan={plan} onEdit={edit} />
          </View>
          <View style={styles.growth}>
            <Growth plan={plan} portfolio={portfolio} />
          </View>
        </View>
        {overrides}
        {form}
      </Card>
    </>
  );
}

function Plan({ plan, onEdit }: { plan: AutoInvest; onEdit(): void }) {
  const { currency, monthly, day, from, goal, until, split } = plan;
  const { now, refreshing } = useApps();
  const note = returnsNote(plan, now?.returns, refreshing !== undefined, today().slice(0, 7));
  const styles = useStyles();
  const { saved } = useFormsContext();
  return (
    <>
      <View style={styles.title}>
        <View style={styles.name}>
          <Text type="heading">AutoInvest</Text>
        </View>
        {saved === 'autoInvest' && <Saved />}
        <Button label="Edit" fullLabel="Edit AutoInvest" onPress={onEdit} />
      </View>
      <View>
        <ListRow name="Every month">
          <Amount money={{ minor: monthly, currency }} />
        </ListRow>
        <ListRow name="Day of the month">{String(day)}</ListRow>
        {from !== undefined && <ListRow name="First month">{monthName(from)}</ListRow>}
        <ListRow name="Goal">
          <Amount money={{ minor: goal, currency }} />
        </ListRow>
        <ListRow name="Goal date">{dateName(until)}</ListRow>
      </View>
      <View role="table" aria-label="Split">
        <Columns header cells={['Instrument', 'Split', '5-year return']} />
        {split.map(({ name, share, yearlyReturn, symbol, typed }, i) => (
          <Columns key={i} detail={symbol === undefined || typed ? 'Typed by you' : undefined} cells={[name, `${share}%`, rateText(yearlyReturn)]} />
        ))}
      </View>
      {note && (
        <Text type="small" color={note.failed ? 'loss' : 'inkMuted'} role={note.failed ? 'alert' : undefined}>
          {note.text}
        </Text>
      )}
      <AverageReturn rate={averageReturn(split)} />
    </>
  );
}

function Columns({ cells, detail, header = false }: { cells: [name: string, share: string, yearlyReturn: string]; detail?: string; header?: boolean }) {
  const styles = useStyles();
  return (
    <View role="row" style={[styles.row, header && styles.header]}>
      {cells.map((text, i) => (
        <View key={i} role={header ? 'columnheader' : i === 0 ? 'rowheader' : 'cell'} style={i === 0 ? styles.name : i === 1 ? styles.share : styles.return}>
          <Text type={header || i > 0 ? 'body' : 'bodyStrong'} color={header ? 'inkMuted' : 'ink'}>
            {text}
          </Text>
          {i === 0 && detail !== undefined && <Text type="small" color="inkMuted">{detail}</Text>}
        </View>
      ))}
    </View>
  );
}

/** Also in the form, where it changes while typing. */
export function AverageReturn({ rate }: { rate: number | undefined }) {
  const styles = useStyles();
  return (
    <View style={styles.average}>
      <View style={styles.words}>
        <Text type="bodyStrong">Average yearly return</Text>
        <Text type="small" color="inkSoft">
          Last 5 years of this split. At most 20% is counted.
        </Text>
      </View>
      <Text type="amount" role="none">
        {rate === undefined ? '–' : rateText(rate)}
      </Text>
    </View>
  );
}

function Growth({ plan, portfolio: { value } }: { plan: AutoInvest; portfolio: Portfolio }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const day = today();
  const projection = useMemo(() => projectionOf(plan, value, day), [plan, value, day]);
  const { currency, goal, until } = plan;
  if (!projection) return <Text role="alert">{until <= day ? 'Your goal date has passed. Edit AutoInvest and choose a new one.' : 'The split has to be 100% in total. Edit AutoInvest to fix it.'}</Text>;
  const thousands = (minor: number) => formatMoney(inThousands(minor, currency));
  const status = statusText(projection, currency, formatMoney);
  const end = monthOfDate(until);
  return (
    <>
      <View style={styles.result}>
        <View>
          <Text color="inkMuted" role="heading" aria-level={2}>
            Projected value in {end}
          </Text>
          <Text type={wide ? 'amountLarge' : 'amount'} role="none">
            {thousands(projection.value)}
          </Text>
        </View>
        <View style={wide && styles.right}>
          {wide && <Text color="inkMuted">Status</Text>}
          <Text type="heading" role="none" color={status.color}>
            {status.text}
          </Text>
        </View>
      </View>
      <View>
        <GrowthChart
          points={projection.points}
          goal={goal}
          goalText={`Goal ${formatMoney({ minor: goal, currency })}`}
          label={`Grows to ${thousands(projection.value)} by ${end}. The goal is ${formatMoney({ minor: goal, currency })}.`}
        />
        <View style={styles.ends}>
          <Text type="small" color="inkMuted">Today</Text>
          <Text type="small" color="inkMuted">{end}</Text>
        </View>
      </View>
      <View style={styles.keys}>
        <Explained of="plan">{`Your split, ${rateText(projection.rate)} a year`}</Explained>
        <Explained of="range">{`S&P 500 long term, ${range} a year`}</Explained>
        <Explained of="paid">{`Today’s value and deposits, ${thousands(projection.paid)}`}</Explained>
      </View>
      <View>
        <ListRow name={projection.overridden ? 'To reach the goal, invest in months without an override' : 'To reach the goal, invest every month'}>{projection.needed === undefined ? 'No payments left' : formatMoney(roundedUp(projection.needed, currency))}</ListRow>
        <ListRow name={`If growth is only ${rateText(LONG_TERM_GROWTH.low)} a year`}>{thousands(projection.careful)}</ListRow>
      </View>
      <Text type="small" color="inkMuted">
        Past returns don’t predict future ones. Before inflation and tax.
      </Text>
    </>
  );
}

function Explained({ of, children }: { of: 'plan' | 'range' | 'paid'; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.explained}>
      <Key of={of} />
      <Text color="inkSoft" style={styles.words}>{children}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[56] },
  plan: { flex: 2, gap: space[20] },
  growth: { flex: 3, gap: space[20] },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[12], borderTopWidth: 1, borderColor: colors.line },
  header: { paddingTop: 0, borderTopWidth: 0 },
  name: { flex: 1 },
  share: { width: 56, alignItems: 'flex-end' },
  return: { width: 104, alignItems: 'flex-end' },
  average: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], padding: space[16], borderRadius: radius.field, backgroundColor: colors.page },
  words: { flexShrink: 1 },
  result: { flexDirection: wide ? 'row' : 'column', justifyContent: 'space-between', flexWrap: 'wrap', gap: wide ? space[16] : space[4] },
  right: { alignItems: 'flex-end' },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[8] },
  keys: { flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', columnGap: space[20], rowGap: space[8] },
  explained: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
}));
