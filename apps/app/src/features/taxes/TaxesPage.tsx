import { formatMoney, type TaxEntry } from '@love/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { messageOf } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { Amount, Button, Card, ChoiceCard, ListRow, makeStyles, space, Text, useTheme } from '../../ui';
import { CURRENCY, nameOf, whole } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { attempt, type PlanData } from '../plan/plan';
import { LimitBar } from './LimitBar';
import { Postpone } from './Postpone';
import { nextPayments, TEMPLATES, yearOfTaxes, type YearOfTaxes } from './taxes';
import { useTaxes } from './TaxesProvider';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** The yearly limit and the next payments. */
export function TaxesPage() {
  const { data, error, year } = useTaxes();
  const { wide } = useTheme();
  const { leave } = useFormsContext();
  return (
    <Page title="Taxes" above={!wide && <BackLink label="More" onPress={() => leave(() => router.navigate('/more'))} />}>
      {error !== undefined && (
        <Text role="alert" color="loss">
          {error}
        </Text>
      )}
      {!data ? error === undefined && <Text role="status">Opening your data…</Text> : data.uses.length === 0 ? <Start /> : <Used data={data} year={year} />}
    </Page>
  );
}

/** Before a setup is in use. */
function Start() {
  const styles = useStyles();
  const { start, data } = useTaxes();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const choose = async (chosen: number) => {
    if (busy) return;
    setBusy(true);
    try {
      await start(chosen);
    } catch (reason) {
      setProblem(`This was not saved. ${messageOf(reason)}`);
      setBusy(false);
    }
  };
  if (data!.setups.length > 0) return <SeeSetups text="No tax setup is in use, so taxes aren’t counted." />;
  return (
    <View style={styles.start}>
      <Text type="heading">How are you taxed?</Text>
      {TEMPLATES.map(({ template, detail }, i) => (
        <ChoiceCard key={template.name} name={template.name} detail={detail} onPress={() => void choose(i)} />
      ))}
      {problem !== undefined && (
        <Text role="alert" color="loss">
          {problem}
        </Text>
      )}
      <Text color="inkMuted">You can compare them, change every number, and switch later. Love helps you plan and isn’t tax advice.</Text>
    </View>
  );
}

function SeeSetups({ text }: { text: string }) {
  return (
    <Card>
      <Text role="alert">{text}</Text>
      <Button label="Tax setups" look="outline" onPress={() => router.push('/taxes/setups')} />
    </Card>
  );
}

function Used({ data, year }: { data: PlanData; year: number }) {
  const { result, problem } = attempt(() => ({ taxes: yearOfTaxes(data, year), payments: nextPayments(data, today()) }));
  const { wide } = useTheme();
  if (!result) return <SeeSetups text={problem} />;
  const { taxes, payments } = result;
  return (
    <>
      <Limit taxes={taxes} year={year} />
      <Postpone data={data} year={year} />
      <Card title={wide ? 'Next tax payments' : undefined}>
        {!wide && <Total taxes={taxes} year={year} />}
        <Payments payments={payments} year={year} />
        {!wide && <Compare />}
      </Card>
    </>
  );
}

function Limit({ taxes, year }: { taxes: YearOfTaxes; year: number }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { income = 0, postponed = 0, limit, leftToLimit = 0 } = taxes.last ?? {};
  return (
    <Card>
      <View style={styles.top}>
        <View>
          <Text color="inkMuted">
            {year} income{limit === undefined ? '' : ' towards your yearly limit'}
          </Text>
          <Amount type="amountLarge" money={{ minor: income, currency: CURRENCY }} />
          {limit === undefined ? (
            <Text color="inkMuted">This tax setup has no yearly limit.</Text>
          ) : (
            <Text type="bodyStrong" color={leftToLimit < 0 ? 'loss' : 'profit'}>
              {money(Math.abs(leftToLimit))} {leftToLimit < 0 ? 'over' : 'below'} the limit
            </Text>
          )}
        </View>
        {wide && (
          <View>
            <Total taxes={taxes} year={year} />
            <Compare />
          </View>
        )}
      </View>
      {limit !== undefined && <LimitBar income={income} postponed={postponed} limit={limit} />}
      {postponed > 0 && (
        <Text type="small" color="inkSoft">
          {money(postponed)} postponed to a later year
        </Text>
      )}
    </Card>
  );
}

function Total({ taxes: { last, total, perMonth }, year }: { taxes: YearOfTaxes; year: number }) {
  return (
    <View>
      <Text color="inkMuted">Taxes, {last?.setup.name ?? `none in ${year}`}</Text>
      <Text type="heading">{formatMoney(whole(perMonth))} a month</Text>
      <Text color="inkMuted">
        {money(total)} for {year}
      </Text>
    </View>
  );
}

function Compare() {
  const { leave } = useFormsContext();
  return <Button label="Compare tax setups" look="text" onPress={() => leave(() => router.push('/taxes/setups'))} />;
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

const useStyles = makeStyles(({ wide }) => ({
  start: { gap: space[12], width: '100%', maxWidth: wide ? 560 : undefined },
  top: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[20] },
}));
