import { daysLate, formatMoney } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Button, Card, ListRow, makeStyles, Progress, space, Text, useTheme } from '../../ui';
import { shortDate } from '../items/dates';
import { CURRENCY, nameOf } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { gainColor, inWhole, percentOf } from '../investments/investments';
import { isTaxed } from '../taxes/taxes';
import type { OverviewState } from './useOverview';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

export function LimitCard({ overview: { taxes, problem }, data, year }: OverviewState) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  const open = (page: '/taxes' | '/taxes/presets') => leave(() => router.navigate(page));
  const { wide } = useTheme();
  if (problem !== undefined || !isTaxed(data.uses)) {
    return (
      <Card title="Taxes" quiet tall={wide}>
        <Text role={problem === undefined ? undefined : 'alert'}>{problem ?? 'No taxes are taken off your income. Set them up if you’re a freelancer, or enter your pay before tax.'}</Text>
        <Button label={problem === undefined ? 'Set up taxes' : 'Open taxes'} look="text" onPress={() => open(problem === undefined ? '/taxes/presets' : '/taxes')} />
      </Card>
    );
  }
  const { limit, leftToLimit = 0, income = 0, postponed = 0 } = taxes.last ?? {};
  if (limit === undefined) return null;
  return (
    <Card tall={wide}>
      <View style={styles.limit}>
        <Text type={wide ? 'subheading' : 'bodyStrong'} role="heading" aria-level={2}>
          Yearly income limit
        </Text>
        <Text type={wide ? 'amount' : 'heading'} role="none" color={leftToLimit < 0 ? 'loss' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
          {money(Math.abs(leftToLimit))} {leftToLimit < 0 ? 'over' : 'left'}
        </Text>
      </View>
      <Progress label="Yearly income limit" value={limit > 0 ? income / limit : 2} />
      <Text color="inkMuted">
        {money(income)} of {money(limit)} in {year}
        {postponed > 0 ? `, with ${money(postponed)} postponed` : ''}.
      </Text>
      <Button label={postponed > 0 ? 'Review postponed income' : 'Postpone income'} look="text" onPress={() => open('/taxes')} />
    </Card>
  );
}

/** What the Trading 212 portfolio is worth, in the main currency once there is a rate. */
export function PortfolioCard({ portfolio, data }: OverviewState) {
  const { leave } = useFormsContext();
  const { wide } = useTheme();
  if (!portfolio) return null;
  const { currency, value, gain, rate } = portfolio;
  const inMain = (minor: number) => (rate ? inWhole(minor * rate.perUnit, CURRENCY) : inWhole(minor, currency));
  const percent = gain === undefined ? undefined : percentOf(gain, value - gain);
  const about = [
    ...(rate ? [`${formatMoney(inWhole(value, currency))} at ${rate.perUnit.toFixed(2)} Kč per ${currency}.`] : []),
    ...(data.autoInvest ? [`${formatMoney({ minor: data.autoInvest.monthly, currency: data.autoInvest.currency })} invested every month${data.autoInvest.overrides?.length ? ', unless overridden' : ''}.`] : []),
  ];
  return (
    <Card title="Trading 212 portfolio" quiet tall={wide}>
      <View>
        <Text type="amount" role="none">
          {formatMoney(inMain(value))}
        </Text>
        {gain !== undefined && (
          <Text type="bodyStrong" color={gainColor(gain)}>
            {formatMoney(inMain(gain), { sign: true })}
            {percent !== undefined && ` (${percent})`} total return
          </Text>
        )}
      </View>
      {about.length > 0 && <Text color="inkMuted">{about.join(' ')}</Text>}
      <Button label="View investments" look="text" onPress={() => leave(() => router.navigate('/investments'))} />
    </Card>
  );
}

/** Unpaid invoices, and what is planned next. */
export function ComingUpCard({ overview: { comingUp }, data, year, invoicing, day }: OverviewState) {
  const { wide } = useTheme();
  const inYear = (month: string) => (month.startsWith(String(year)) ? '' : ` ${month.slice(0, 4)}`);
  return (
    <Card title="Coming up" quiet tall={wide}>
      {comingUp.length === 0 && <Text color="inkSoft">Nothing is planned for the next 12 months.</Text>}
      <View>
        {comingUp.map((one) => {
          const amount = <Amount money={{ minor: one.minor, currency: CURRENCY }} sign />;
          if (one.kind === 'tax') {
            const { dueOn } = one;
            // What has one tax is known by its own name, such as Paušální daň.
            const setup = data.setups.find(({ id }) => id === one.setupId);
            const name = setup?.rules.length === 1 ? setup.name : one.name;
            return (
              <ListRow key={`${dueOn} ${name}`} name={name} detail={`Due ${shortDate(dueOn, year)}`}>
                {amount}
              </ListRow>
            );
          }
          if (one.kind === 'invoice') {
            const late = daysLate(one.dueOn, day);
            const invoice = invoicing?.invoices.find(({ id }) => id === one.invoiceId);
            return (
              <ListRow key={`invoice ${one.invoiceId}`} name={`${invoice?.client ?? 'An'} invoice`} detail={late > 0 ? `Overdue, ${late} ${late === 1 ? 'day' : 'days'} late` : `Due ${shortDate(one.dueOn, year)}`} late={late > 0}>
                {amount}
              </ListRow>
            );
          }
          const { month, streamId } = one;
          return (
            <ListRow key={`${month} ${streamId}`} name={data.streams.find(({ id }) => id === streamId)?.name ?? 'Income'} detail={`In ${nameOf(month)}${inYear(month)}`}>
              {amount}
            </ListRow>
          );
        })}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  limit: wide ? { gap: space[8] } : { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[16] },
}));
