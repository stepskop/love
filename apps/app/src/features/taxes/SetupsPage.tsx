import { formatMoney } from '@love/core';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Amount, Badge, Button, Card, ListRow, makeStyles, Progress, radius, Saved, space, Text, useTheme } from '../../ui';
import { CURRENCY, whole } from '../items/items';
import { FormRow } from '../items/FormRow';
import { Messages } from '../items/Messages';
import type { Param } from '../items/useForms';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { SetupSummary } from './SetupSummary';
import { describeRule, describeUse, entriesOf, sumOf } from './taxes';
import { useSetupsPage, type SetupsPageState } from './useSetupsPage';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** `param` is the part of the address that says which form is open. */
export function SetupsPage({ param }: { param: Param }) {
  const styles = useStyles();
  const { setup, ...address } = useLocalSearchParams<{ setup?: string; open?: string; item?: string }>();
  const { wide } = useTheme();
  const page = useSetupsPage(setup, address[param], param);
  const { form, alone, loaded, error, setups, unreadable, onOpen, close } = page;
  if (!wide && form) {
    return (
      <Page title={form.title} above={<BackLink label="Tax setups" onPress={close} />}>
        {form.content}
      </Page>
    );
  }
  const result = setups.find((one) => one.setup.id === page.setup?.id)?.result;
  const income = setups.find(({ result }) => result)?.result?.income;
  const newSetup = <Button label="New setup" look="outline" wide={!wide} onPress={() => onOpen({ what: 'new' })} />;
  return (
    <Page title="Tax setups" above={<BackLink label="Taxes" onPress={() => router.dismissTo('/taxes')} />} beside={wide && loaded && newSetup}>
      {!loaded && <Text role="status">{error ?? 'Opening your data…'}</Text>}
      {income !== undefined && income > 0 && <Text color="inkSoft">The same {money(income)} of income, taxed in different ways.</Text>}
      <Messages {...page} />
      {alone && <View style={styles.alone}>{form?.content}</View>}
      <View style={styles.cards}>
        {setups.map((one) => (
          <SetupCard key={one.setup.id} {...one} page={page} />
        ))}
      </View>
      {unreadable.length > 0 && (
        <Card>
          {unreadable.map(({ id, name }) => (
            <ListRow key={id} name={name || 'A setup'} detail="From a newer version of Love. Update the app to see it." />
          ))}
        </Card>
      )}
      <View style={wide && styles.columns}>
        {page.setup && (
          <View style={wide && styles.setup}>
            <Setup {...page} setup={page.setup} />
          </View>
        )}
        {wide && page.setup && result && (
          <View style={styles.summary}>
            <SetupSummary setup={page.setup} result={result} year={page.year} />
          </View>
        )}
      </View>
      {!wide && loaded && newSetup}
    </Page>
  );
}

/** One of the setups to compare. */
function SetupCard({ setup, inUse, result, problem, page }: SetupsPageState['setups'][number] & { page: SetupsPageState }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const picked = page.setup?.id === setup.id;
  return (
    <Pressable role="button" aria-pressed={picked} onPress={() => page.choose(setup.id)} style={[styles.card, picked && styles.picked]}>
      <View style={styles.row}>
        <Text type="bodyStrong" style={styles.name}>
          {setup.name}
        </Text>
        {inUse && <Badge>In use</Badge>}
        {page.saved === setup.id && <Saved />}
        {!wide && result && <Amount money={whole(result.taxes)} />}
      </View>
      {result ? (
        <>
          {wide && (
            <View>
              <Text color="inkMuted">Taxes for {page.year}</Text>
              <Amount type="amount" money={whole(result.taxes)} />
            </View>
          )}
          <Progress label={`${setup.name}, share of income`} value={Math.min(1, result.shareOfIncome)} />
          <View style={styles.row}>
            <Text color="inkMuted">{(result.shareOfIncome * 100).toFixed(1)}% of income</Text>
            <Text type="bodyStrong">You keep {formatMoney(whole(result.keptPerMonth))} a month</Text>
          </View>
          {result.leftToLimit !== undefined && result.leftToLimit < 0 && (
            <Text type="small" color="loss">
              Your income is {money(-result.leftToLimit)} over its limit.
            </Text>
          )}
        </>
      ) : (
        <Text color="loss">{problem}</Text>
      )}
    </Pressable>
  );
}

/** What the chosen setup is made of. On a wide screen, a form opens in the place of what it changes. */
function Setup({ setup, setups, uses, year, open, saved, onOpen, form }: SetupsPageState & { setup: NonNullable<SetupsPageState['setup']> }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const result = setups.find((one) => one.setup.id === setup.id)?.result;
  const used = describeUse(uses, setup.id);
  const editing = wide && (open?.what === 'setup' || open?.what === 'use');
  const adding = (what: 'tax' | 'value') => wide && open?.what === what && open.key === undefined;
  const row = (what: 'tax' | 'value', key: string, name: string, detail: string, amount?: string) => (
    <FormRow
      key={key}
      name={name}
      detail={detail}
      saved={saved === `${setup.id} ${what} ${key}`}
      onPress={() => onOpen({ what, key })}
      form={open?.what === what && open.key === key && form?.content}
    >
      {amount}
    </FormRow>
  );
  const { yearlyIncomeLimit: limit } = setup;
  return (
    <Card>
      {editing && form?.content}
      <View>
        <Text type="heading">{setup.name}</Text>
        <Text color="inkSoft">{used === undefined ? 'Not in use' : `In use. ${used}`}</Text>
        <Text color="inkSoft">{limit === undefined ? 'No yearly income limit' : `Yearly income limit ${money(limit)}`}</Text>
      </View>
      {!editing && (
        <View style={styles.actions}>
          <Button label={used === undefined ? 'Use this setup' : 'Change when it’s used'} look="text" onPress={() => onOpen({ what: 'use' })} />
          <Button label="Edit setup" look="text" onPress={() => onOpen({ what: 'setup' })} />
        </View>
      )}

      <View>
        <Text type="subheading">Taxes</Text>
        {setup.rules.map((rule) => row('tax', rule.key, rule.name, describeRule(rule), result && `${money(sumOf(entriesOf(result, rule.key)))}${wide ? ` for ${year}` : ''}`))}
        {adding('tax') ? form?.content : <Button label="Add tax" look="text" onPress={() => onOpen({ what: 'tax' })} />}
      </View>

      <View>
        <Text type="subheading">Shared values</Text>
        <Text type="small" color="inkMuted">
          Work something out once and use it in every formula.
        </Text>
        {setup.values.map(({ key, expression }) => row('value', key, key, expression))}
        {adding('value') ? form?.content : <Button label="Add value" look="text" onPress={() => onOpen({ what: 'value' })} />}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  cards: { flexDirection: wide ? 'row' : 'column', flexWrap: wide ? 'wrap' : 'nowrap', gap: wide ? space[16] : space[12] },
  card: {
    ...(wide && { flexGrow: 1, flexBasis: '30%' as const }),
    gap: space[12],
    padding: wide ? space[20] : space[16],
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  picked: { borderColor: colors.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[12] },
  name: { flex: 1 },
  // The form has space around it for a list. The page has its own.
  alone: { marginVertical: -space[8] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  setup: { flex: 1 },
  summary: { width: 360 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20], marginTop: -space[12] },
}));
