import { correctionId, investedToday, planYear, uuidv7, type CorrectionAmount, type Edit, type Month } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { worthIn } from '../investments/investments';
import { withReturns } from '../investments/returns';
import { useFormsContext } from '../items/FormsProvider';
import { knownFrom, withRate, type PlanData } from '../plan/plan';
import type { SpendingFields } from '../spending/SpendingForm';
import { useSpending } from '../spending/SpendingProvider';
import { chosenPeriod, investedIn, onceIn, overviewOf, periodName, spanOf, usedBars, type RangeName, type Span } from './overview';

/** What is open over the page: a form of one-time spending, by id or new, of the correction of a month, of savings, by id or new, the list of all savings, the list of the payments of one of them, or the form of one payment. */
export type Editing =
  | { what: 'once'; id?: string }
  | { what: 'correction'; month: Month }
  | { what: 'saving'; id?: string; /** Closing it goes back there. */ fromList?: boolean }
  | { what: 'savings' }
  | { what: 'payments'; id: string; fromList?: boolean }
  | { what: 'payment'; id: string; payment: string; fromList?: boolean };

/** What the wide and the narrow layout have in common. */
export function useOverview(saved: PlanData) {
  const store = useStore();
  const apps = useApps().now;
  const portfolio = connectedTo('trading212', apps)?.data;
  const returns = apps?.returns;
  const data = useMemo(() => {
    const plan = withRate(saved, portfolio);
    return { ...plan, ...(plan.autoInvest && { autoInvest: withReturns(plan.autoInvest, returns) }) };
  }, [saved, portfolio, returns]);
  const day = today();
  const worth = useMemo(() => {
    const plan = data.autoInvest;
    if (!plan) return portfolio;
    const value = portfolio ? worthIn(portfolio, plan.currency) : apps && plan.invested && investedToday(plan, day);
    // In the currency of the plan, because the payments are too.
    return value === undefined ? portfolio : { value, currency: plan.currency };
  }, [data, portfolio, apps, day]);
  const { add, change, remove, removeCorrection, removeSavings, removePayment, ...messages } = useSpending();
  const now = day.slice(0, 7);
  const year = planYear(day);
  const [range, setRange] = useState<RangeName>('year');
  /** The one before the person's own months. */
  const [before, setBefore] = useState<RangeName>('year');
  const [custom, setCustom] = useState<Span>(() => spanOf('year', year, now));
  const [picked, setPicked] = useState<string>();
  const [pointed, setPointed] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  const { leave, saved: justSaved, showSaved } = useFormsContext();
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const newId = useRef<string>(undefined);

  const span = range === 'custom' ? custom : spanOf(range, year, now);
  const overview = useMemo(() => overviewOf(data, span, year), [data, span.from, span.to, year]);
  const investedByPeriod = useMemo(
    () => new Map(overview.periods.map(({ period }) => [period, investedIn(data, worth, period, overview.shown, day)])),
    [data, worth, overview, day],
  );
  const bars = useMemo(() => usedBars(data), [data]);
  const chosen = chosenPeriod(overview.periods, picked, now);
  // Not while a form is open, because it belongs to the chosen month.
  const period = (!editing && overview.periods.find((one) => one.period === pointed)) || chosen;

  const edit = (next: Editing | undefined) => {
    newId.current = undefined;
    setEditing(next);
  };
  /** Everything outside a form closes it. */
  const leaving = (go: () => void) =>
    leave(() => {
      edit(undefined);
      go();
    }, true);

  const correctionFor = (month: Month) => {
    const name = periodName(month, year);
    const others = { ...data, corrections: (data.corrections ?? []).filter((one) => one.month !== month) };
    const endOf = (all: PlanData) => overviewOf(all, { from: month, to: month }, year).periods[0]!.freeMoney;
    const correction = data.corrections?.find((one) => one.month === month)?.amount;
    return {
      month: name,
      correction,
      freeMoney: endOf(data),
      before: { planned: endOf(others), back: month <= knownFrom(others, year) },
      endWith: (amount: CorrectionAmount) => endOf({ ...others, corrections: [...others.corrections, { month, amount }] }),
      onSave: async (amount: CorrectionAmount) => {
        await store.save([{ kind: 'correction', id: correctionId(month), fields: { month, amount }, deleted: false }]);
        showSaved(`correction ${month}`);
      },
      ...(correction && { onRemove: () => removeCorrection(month, `The correction in ${name}`) }),
      onClose: () => edit(undefined),
    };
  };

  return {
    ...messages,
    data,
    year,
    now,
    overview,
    range,
    custom,
    /** The chosen range, also where the plan has no months. */
    span,
    onRange: (next: RangeName) =>
      leaving(() => {
        if (next === 'custom' && range !== 'custom') {
          setCustom(span); // What is shown now, to change from there.
          setBefore(range);
        }
        setRange(next);
      }),
    /** Back from own months to the range before them. */
    onRangeBefore: () => leaving(() => setRange(before)),
    onCustom: (part: Partial<Span>) => leaving(() => setCustom({ ...custom, ...part })),
    /** What the page shows: the period under the mouse, else the chosen one. */
    period,
    chosen,
    /** Pointing at a column shows it until the mouse leaves. */
    onPoint: (at: string, inside: boolean) => setPointed((before) => (inside ? at : before === at ? undefined : before)),
    onPick: (next: string) => leaving(() => setPicked(next)),
    once: period && overview.shown ? onceIn(data.spending, period.period, overview.shown) : [],
    /** What the list of where money goes has in every range. */
    bars,
    portfolio,
    /** At the end of what is shown. */
    invested: period && investedByPeriod.get(period.period),
    /** Whether anything is known about investments, also when it isn't for what is shown. */
    invests: investedIn(data, worth, now, undefined, day) !== undefined,
    /** At the end of each period in the range. */
    investedByPeriod,
    editing,
    /** What the form of a correction needs, while it is open. */
    correcting: editing?.what === 'correction' ? correctionFor(editing.month) : undefined,
    saved: justSaved,
    onEdit: (next: Editing) => leaving(() => edit(next)),
    close: () => edit(undefined),
    saveOnce: async (id: string | undefined, fields: Partial<SpendingFields>) => {
      if (id !== undefined) await change(id, fields);
      else await add((newId.current ??= uuidv7(Date.now(), getRandomBytes(10))), fields);
      showSaved(id ?? newId.current!);
    },
    removeOnce: (item: { id: string; name: string }) => remove(item),
    saveSavings: async (id: string, edits: Edit[]) => {
      await store.save(edits);
      showSaved(id);
    },
    savePayment: async (id: string, edits: Edit[]) => {
      await store.save(edits);
      showSaved(id);
    },
    removeSavings,
    removePayment,
  };
}

export type OverviewState = ReturnType<typeof useOverview>;

/** The first month of a month or a year that is shown, for something new in it. */
export const firstMonthOf = (period: string, shown: Span | undefined): Month => {
  const first = period.length === 4 ? `${period}-01` : period;
  return shown && first < shown.from ? shown.from : first;
};
