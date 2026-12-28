import { formatMoney, NO_TAXES, type TaxRule } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, FoldingList, LineOrForm, ListRow, makeStyles, Saved, space, Text, useTheme } from '../../ui';
import { CURRENCY, whole } from '../items/items';
import { FormRow } from '../items/FormRow';
import { useFormsContext } from '../items/FormsProvider';
import type { Open } from './open';
import { describePeriod, describeRule, entriesOf, sumOf } from './taxes';
import type { ShownPeriod, TaxesPageState } from './useTaxesPage';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** How the user is taxed now, with everything that can be changed. Other months are folded under it. */
export function PeriodCard({ page, current }: { page: TaxesPageState; current: ShownPeriod }) {
  const styles = useStyles();
  const { others, picked, show } = page;
  return (
    <Card>
      <Period page={page} period={current} main />
      {others.length > 0 && (
        <View style={styles.others}>
          <Text type="subheading">Other months</Text>
          {others.map((one) => {
            const shown = picked === one.from;
            const label = shown ? 'Hide' : 'Show';
            return (
              <View key={one.from}>
                <ListRow name={describePeriod(one)} detail={one.name}>
                  <Button label={label} fullLabel={`${label} ${describePeriod(one)}`} look="text" onPress={() => show(shown ? undefined : one)} />
                </ListRow>
                {shown && (
                  <View style={styles.other}>
                    <Period page={page} period={one} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

/** On a wide screen, a form opens in the place of what it changes. */
function Period({ page: { open, saved, picked, form, onOpen }, period, main = false }: { page: TaxesPageState; period: ShownPeriod; main?: boolean }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { leave } = useFormsContext();
  const { from, setup, name, numbers } = period;
  const press = (next: Open) => () => onOpen(period, next);
  const formFor = (what: Open['what'], key?: string) => wide && picked === from && open?.what === what && ('key' in open ? open.key : undefined) === key && form?.content;

  const result = numbers?.result;
  const top = (
    <View style={styles.top}>
      <View style={styles.name}>
        <View style={styles.row}>
          <Text type="heading" style={styles.shrink}>
            {name}
          </Text>
          {setup && <Button label="Edit" fullLabel={`Edit ${name}`} look="text" onPress={press({ what: 'start' })} />}
          {saved === from && <Saved />}
        </View>
        <Text type="small" color="inkMuted">{describePeriod(period)}</Text>
      </View>
      {result && setup?.id !== NO_TAXES && (
        <View style={styles.numbers}>
          <Text type="amount">{formatMoney(whole(result.perMonth))} a month</Text>
          <Text type="small" color="inkMuted">
            {money(result.taxes)} for {numbers.year}
            {result.income > 0 && `, ${(result.shareOfIncome * 100).toFixed(1)}% of income`}
          </Text>
        </View>
      )}
    </View>
  );
  const change = main && <Button label="Change how you’re taxed" look="outline" wide={!wide} onPress={() => leave(() => router.push('/taxes/presets'))} />;
  if (!setup) {
    return (
      <>
        {top}
        <Text color="inkSoft">These taxes are from a newer version of Love, or were removed on another device. Update the app to see them, or change how you’re taxed.</Text>
        {change}
      </>
    );
  }
  if (setup.id === NO_TAXES) {
    return (
      <>
        <LineOrForm form={formFor('start')}>{top}</LineOrForm>
        <Text color="inkSoft">What you enter under Incomes is counted as money you keep.</Text>
        {change}
      </>
    );
  }

  const amountOf = (rule: TaxRule) => {
    const entries = entriesOf(result, rule.key);
    const [first] = entries;
    if (rule.per === 'month' && first && entries.every(({ amount }) => amount.minor === first.amount.minor)) return money(first.amount.minor);
    // Not the same every month, so it is the whole year.
    return `${money(sumOf(entries))}${rule.per === 'month' ? ` in ${numbers?.year}` : ''}`;
  };
  const { yearlyIncomeLimit: limit } = setup;
  const { leftToLimit } = result ?? {};
  const limitDetail = limit === undefined ? 'You can set one' : leftToLimit === undefined ? undefined : `${money(Math.abs(leftToLimit))} ${leftToLimit < 0 ? 'over' : 'left'} in ${numbers?.year}`;
  return (
    <>
      <LineOrForm form={formFor('start')}>{top}</LineOrForm>
      {numbers?.problem !== undefined && (
        <Text role="alert" color="loss">
          {numbers.problem}
        </Text>
      )}
      <View>
        <FoldingList>
          {setup.values.map(({ key, expression }, i) => (
            <FormRow key={`value ${key}`} name={key} detail={`Shared value, ${expression}`} saved={saved === `${from} value ${key}`} onPress={press({ what: 'value', key })} form={formFor('value', key)}>
              {result && money(result.values[i]!)}
            </FormRow>
          ))}
          {setup.rules.map((rule) => (
            <FormRow key={`tax ${rule.key}`} name={rule.name} detail={describeRule(rule)} saved={saved === `${from} tax ${rule.key}`} onPress={press({ what: 'tax', key: rule.key })} form={formFor('tax', rule.key)}>
              {result && amountOf(rule)}
            </FormRow>
          ))}
          {formFor('tax') || formFor('value')}
          {!formFor('start') && (
            <FormRow name="Yearly income limit" detail={limitDetail} onPress={press({ what: 'start' })}>
              {limit === undefined ? 'None' : money(limit)}
            </FormRow>
          )}
        </FoldingList>
      </View>
      {formFor('new')}
      <View style={styles.actions}>
        <View style={styles.buttons}>
          <Button label="Add tax" look="text" onPress={press({ what: 'tax' })} />
          <Button label="Add shared value" look="text" onPress={press({ what: 'value' })} />
          {main && <Button label="New rates from a month" look="text" onPress={press({ what: 'new' })} />}
        </View>
        {change}
      </View>
    </>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  top: { flexDirection: wide ? 'row' : 'column', flexWrap: wide ? 'wrap' : 'nowrap', justifyContent: 'space-between', columnGap: space[20], rowGap: space[12] },
  name: { flexShrink: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
  numbers: { alignItems: wide ? 'flex-end' : 'flex-start' },
  shrink: { flexShrink: 1 },
  actions: wide ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[12] } : { gap: space[8] },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20] },
  others: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[20] },
  other: { gap: space[16], paddingVertical: space[20], paddingLeft: wide ? space[20] : 0, borderBottomWidth: 1, borderBottomColor: colors.line },
}));
