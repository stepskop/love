import { formatMoney, NO_TAXES, type TaxEntry } from '@love/core';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { today } from '../../data/today';
import { Amount, Card, ListRow, Text, useTheme } from '../../ui';
import { CURRENCY, nameOf } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { Messages } from '../items/Messages';
import type { Param } from '../items/useForms';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { attempt, type PlanData } from '../plan/plan';
import { useLayout } from './layout';
import { LimitBar } from './LimitBar';
import { PeriodCard } from './PeriodCard';
import { Postpone } from './Postpone';
import { NoTaxesCard, SetUpCard } from './StartCards';
import { describePeriod, isTaxed, nextPayments, NO_SETUP, yearOfTaxes, yearWith, type YearOfTaxes } from './taxes';
import { useTaxesPage, type TaxesPageState } from './useTaxesPage';
import { WhenPaid, YearSummary } from './YearSummary';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** How the user is taxed, and what it means for the year. `param` is the part of the address that says what is open. */
export function TaxesPage({ param }: { param: Param }) {
  const params = useLocalSearchParams<{ open?: string; item?: string; from?: string }>();
  const { wide } = useTheme();
  const page = useTaxesPage(params.from, params[param], param);
  const { data, error, form, close, current } = page;
  if (!data) {
    return (
      <Page title="Taxes">
        <Text role="status">{error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  if (!wide && form) {
    return (
      <Page title={form.title} above={<BackLink label="Taxes" onPress={close} />}>
        {form.content}
      </Page>
    );
  }
  return (
    <Page title="Taxes">
      <Messages {...page} />
      {current && isTaxed(data.uses) ? <Taxed page={page} data={data} current={current} /> : <NotTaxed data={data} year={page.year} />}
    </Page>
  );
}

/** Before anything is set up. */
function NotTaxed({ data, year }: { data: PlanData; year: number }) {
  const layout = useLayout();
  const { wide } = useTheme();
  const { leave } = useFormsContext();
  const { result, problem } = attempt(() => yearOfTaxes(data, year));
  const none = yearWith(NO_SETUP, data, year).result;
  const { from } = data.uses[0] ?? { from: `${year}-01` };
  return (
    <>
      <View style={layout.cards}>
        {none && <NoTaxesCard year={year} result={none} />}
        <SetUpCard onPress={() => leave(() => router.push('/taxes/presets'))} />
      </View>
      <View style={layout.columns}>
        <View style={layout.main}>
          <Card>
            <View>
              <Text type="heading">No taxes</Text>
              <Text color="inkSoft">In use. {describePeriod({ from, setupId: NO_TAXES })}</Text>
            </View>
            <Text color="inkSoft">You enter your pay after tax, or don’t want taxes in your plan. What you enter under Incomes is counted as money you keep.</Text>
          </Card>
        </View>
        {problem !== undefined && <Text color="loss">{problem}</Text>}
        {wide && result && none && (
          <View style={layout.summary}>
            <YearSummary {...result} year={year}>
              <WhenPaid result={none} />
            </YearSummary>
          </View>
        )}
      </View>
    </>
  );
}

function Taxed({ page, data, current }: { page: TaxesPageState; data: PlanData; current: NonNullable<TaxesPageState['current']> }) {
  const layout = useLayout();
  const { year, alone, form } = page;
  const { result, problem } = attempt(() => ({ taxes: yearOfTaxes(data, year), payments: nextPayments(data, today()) }));
  const limited = result?.taxes.last?.limit !== undefined;
  return (
    <>
      {problem !== undefined && (
        <Text role="alert" color="loss">
          {problem}
        </Text>
      )}
      <View style={layout.columns}>
        <View style={layout.main}>
          {alone && form?.content}
          <PeriodCard page={page} current={current} />
          {limited && <Limit taxes={result.taxes} year={year} />}
          {/* Without a limit there is no reason to postpone, but what is postponed can still be brought back. */}
          {(limited || data.postponements.length > 0) && <Postpone data={data} year={year} />}
        </View>
        {result && (
          <View style={layout.side}>
            <YearSummary {...result.taxes} year={year} small />
            <Card title="Next payments">
              <Payments payments={result.payments} year={year} />
            </Card>
          </View>
        )}
      </View>
    </>
  );
}

function Limit({ taxes: { last }, year }: { taxes: YearOfTaxes; year: number }) {
  const { income = 0, postponed = 0, limit = 0, leftToLimit = 0 } = last ?? {};
  return (
    <Card>
      <View>
        <Text color="inkMuted">{year} income towards your yearly limit</Text>
        <Amount type="amountLarge" money={{ minor: income, currency: CURRENCY }} />
        <Text type="bodyStrong" color={leftToLimit < 0 ? 'loss' : 'profit'}>
          {money(Math.abs(leftToLimit))} {leftToLimit < 0 ? 'over' : 'below'} the limit
        </Text>
      </View>
      <LimitBar income={income} postponed={postponed} limit={limit} />
      {postponed > 0 && (
        <Text type="small" color="inkSoft">
          {money(postponed)} postponed to a later year
        </Text>
      )}
    </Card>
  );
}

function Payments({ payments, year }: { payments: TaxEntry[]; year: number }) {
  if (payments.length === 0) return <Text color="inkSoft">You have nothing to pay yourself in the next 18 months.</Text>;
  const named = new Set(payments.map(({ ruleKey }) => ruleKey)).size > 1;
  return (
    <View>
      {payments.map((entry) => {
        const { dueOn, ruleKey, name, amount, period, setupId } = entry;
        const day = `${Number(dueOn.slice(8))} ${nameOf(dueOn.slice(0, 7))}`;
        return (
          <ListRow key={`${setupId} ${ruleKey} ${period}`} name={dueOn.startsWith(String(year)) ? day : `${day} ${dueOn.slice(0, 4)}`} detail={named ? name : undefined}>
            <Amount money={amount} />
          </ListRow>
        );
      })}
    </View>
  );
}
