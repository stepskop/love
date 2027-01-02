import type { InstrumentReturn, Portfolio } from '@love/connections';
import { averageReturn, formatMoney, planYear, type AutoInvest, type Month } from '@love/core';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { today } from '../../data/today';
import { Button, DateField, Field, Icon, makeStyles, Press, radius, size, space, Text } from '../../ui';
import { FormWindow } from '../items/FormWindow';
import { MonthSelect } from '../items/MonthSelect';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { AddInstrument } from './AddInstrument';
import { AverageReturn } from './AverageReturn';
import { addLine, toAutoInvest, toAutoInvestDraft, totalOf, usualUntil, type AutoInvestDraft } from './investments';
import { captionOf, filledIn, missingFrom, returnOf, returnText } from './returns';

interface AutoInvestFormProps {
  plan?: AutoInvest;
  /** Missing when Trading 212 isn't connected. */
  portfolio?: Portfolio;
  currency: string;
  /** The first month that free money is counted from. */
  first: Month;
  onSave(plan: AutoInvest): Promise<void>;
  onClose(): void;
}

export function AutoInvestForm({ plan, portfolio, currency, first, onSave, onClose }: AutoInvestFormProps) {
  const styles = useStyles();
  const { draft, unsaved, change } = useDraft(toAutoInvestDraft(plan, portfolio, first, today()));
  const { now, updateReturns } = useApps();
  const [asking, setAsking] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const get = async (symbols: string[]) => {
    const missing = missingFrom(now?.returns, symbols, currency);
    if (missing.length === 0) return;
    setAsking((before) => [...before, ...missing]);
    // When it fails, the instrument says so.
    await updateReturns({ currency, symbols: missing }).catch(() => {});
    setAsking((before) => before.filter((symbol) => !missing.includes(symbol)));
  };
  useEffect(() => void get(draft.split.flatMap(({ symbol }) => symbol ?? [])), []);
  const split = filledIn(draft.split, now?.returns, currency);
  const { plan: typed, problems } = toAutoInvest({ ...draft, split }, currency, today());
  // Kept while Trading 212 is connected, for when it no longer is.
  const next = typed && { ...(plan?.invested && { invested: plan.invested }), ...typed, ...(plan?.overrides && { overrides: plan.overrides }) };
  const form = useSaving({ unsaved, save: next && (() => onSave(next)), onClose });
  const shown = form.tried ? problems : { split: [] };
  const total = totalOf(split);
  const sign = formatMoney({ minor: 0, currency }).replace(/[\d\s]/g, '');
  const changeLine = (index: number, part: Partial<AutoInvestDraft['split'][number]>) => change({ split: split.map((line, i) => (i === index ? { ...line, ...part } : line)) });
  // It doesn't need the rest of the form.
  const lines = toAutoInvest({ monthly: '1', goal: '1', day: '1', from: '2000-01', until: '2050-01-01', split }, currency, '2000-01-01').plan?.split;
  return (
    <FormWindow title="Invest plan" form={form}>
      <View style={styles.fields}>
        <View style={styles.half}>
          <Field label={`Every month, ${sign}`} kind="amount" value={draft.monthly} onChangeText={(monthly) => change({ monthly })} error={shown.monthly} autoFocus={!plan} />
        </View>
        <View style={styles.half}>
          <Field label="Day of the month" kind="amount" value={draft.day} onChangeText={(day) => change({ day })} error={shown.day} />
        </View>
        <View style={styles.whole}>
          <MonthSelect label="First month" value={draft.from} year={planYear(today())} onChange={(from) => change({ from })} hint="Nothing is counted as invested before it." error={shown.from} />
        </View>
        {draft.invested !== undefined && (
          <View style={styles.whole}>
            <Field label={`Already invested, ${sign}`} kind="amount" value={draft.invested} onChangeText={(invested) => change({ invested })} hint="What it is worth today. Leave it empty if you’re only starting." error={shown.invested} />
          </View>
        )}
        <View style={styles.half}>
          <Field label={`Goal, ${sign}`} kind="amount" value={draft.goal} onChangeText={(goal) => change({ goal })} error={shown.goal} />
        </View>
        <View style={styles.half}>
          <DateField label="Goal date" value={draft.until} onChange={(until) => change({ until })} min={today()} start={usualUntil(today())} error={shown.until} />
        </View>
      </View>
      <View style={styles.split}>
        <View style={styles.line} aria-hidden>
          <Text color="inkMuted" style={styles.name}>Instrument</Text>
          <Text color="inkMuted" style={styles.number}>Split, %</Text>
          <Text color="inkMuted" style={styles.number}>Return, %</Text>
          <View style={styles.remove} />
        </View>
        {split.map((line, i) => {
          const { name, share, yearlyReturn, symbol } = line;
          const wrong = shown.split[i] ?? {};
          const which = name.trim() || `instrument ${i + 1}`;
          return (
            <View key={i} style={styles.line}>
              <View style={styles.name}>
                {symbol === undefined ? (
                  <Field hideLabel label={`Instrument ${i + 1}`} value={name} onChangeText={(name) => changeLine(i, { name })} error={wrong.name} />
                ) : (
                  <Known line={line} returned={returnOf(now?.returns, symbol, currency)} asking={asking.includes(symbol)} onUse={(yearlyReturn) => changeLine(i, { yearlyReturn, typed: false })} />
                )}
              </View>
              <View style={styles.number}>
                <Field hideLabel label={`Split of ${which}, %`} kind="amount" align="right" value={share} onChangeText={(share) => changeLine(i, { share })} error={wrong.share} />
              </View>
              <View style={styles.number}>
                <Field hideLabel label={`5-year return of ${which}, %`} kind="signed" align="right" value={yearlyReturn} onChangeText={(yearlyReturn) => changeLine(i, { yearlyReturn, ...(symbol !== undefined && { typed: true }) })} error={wrong.yearlyReturn} />
              </View>
              <View style={styles.remove}>{split.length > 1 && (
                <Press hover="shade" role="button" aria-label={`Remove ${which}`} onPress={() => change({ split: split.filter((_, at) => at !== i) })} style={styles.cross}>
                  <Icon name="close" color="inkMuted" />
                </Press>
              )}</View>
            </View>
          );
        })}
        {adding && (
          <AddInstrument
            holdings={portfolio?.holdings ?? []}
            taken={split.map(({ symbol }) => symbol)}
            onPick={(picked) => {
              change({ split: addLine(split, picked) });
              setAdding(false);
              void get([picked.symbol]);
            }}
            onType={() => {
              change({ split: addLine(split) });
              setAdding(false);
            }}
            onClose={() => setAdding(false)}
          />
        )}
        <View style={styles.under}>
          {adding ? <View /> : <Button label="Add instrument" look="text" onPress={() => setAdding(true)} />}
          <Text type="bodyStrong" color={total === 100 ? 'inkMuted' : form.tried ? 'loss' : 'inkSoft'} role={form.tried && total !== 100 ? 'alert' : undefined}>
            {total === 100 ? '100% in total' : `${total}% in total, should be 100%`}
          </Text>
        </View>
        <Text type="small" color="inkMuted">
          Returns are the average for one year over the last 5 years, in {currency} and with dividends. They come from Yahoo Finance prices, and you can type your own.
        </Text>
      </View>
      <AverageReturn rate={lines && averageReturn(lines)} />
    </FormWindow>
  );
}

interface KnownProps {
  line: AutoInvestDraft['split'][number];
  returned?: InstrumentReturn;
  asking: boolean;
  /** Goes back to the calculated return. */
  onUse(yearlyReturn: string): void;
}

/** An instrument that Yahoo Finance knows. Its name isn't typed. */
function Known({ line, returned, asking, onUse }: KnownProps) {
  const { text, missing } = captionOf(line, returned, asking);
  const calculated = returned?.yearlyReturn;
  return (
    <View>
      <Text type="bodyStrong">{line.name}</Text>
      <Text type="small" color={missing ? 'loss' : 'inkMuted'}>{text}</Text>
      {line.typed && calculated !== undefined && <Button label={`Use ${returnText(calculated)}%`} fullLabel={`Use ${returnText(calculated)}% for ${line.name}`} look="text" onPress={() => onUse(returnText(calculated))} />}
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space[14] },
  half: { flexGrow: 1, flexBasis: '45%' },
  whole: { width: '100%' },
  split: { gap: space[8] },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  name: { flex: 1 },
  number: { width: wide ? 84 : 72 },
  remove: { width: size.touch },
  cross: { height: size.control, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field },
  under: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
}));
