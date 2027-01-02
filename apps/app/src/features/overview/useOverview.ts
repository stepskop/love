import { investedToday, planYear, SETTINGS_ID, uuidv7, yearOf, type Month, type PlanStart } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { worthIn } from '../investments/investments';
import { withReturns } from '../investments/returns';
import { useFormsContext } from '../items/FormsProvider';
import { withRate, type PlanData } from '../plan/plan';
import type { SpendingFields } from '../spending/SpendingForm';
import { useSpending } from '../spending/SpendingProvider';
import { chosenPeriod, investedIn, onceIn, overviewOf, spanOf, startOf, usedBars, type RangeName, type Span } from './overview';

/** What is being edited: one-time spending, by id or new, or what free money starts from. */
export type Editing = { what: 'once'; id?: string } | { what: 'start' };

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
  const { add, change, remove, ...messages } = useSpending();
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
  const start = startOf(data, year);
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

  return {
    ...messages,
    data,
    year,
    now,
    overview,
    start,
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
    saved: justSaved,
    onEdit: (next: Editing) => leaving(() => edit(next)),
    close: () => edit(undefined),
    saveOnce: async (id: string | undefined, fields: Partial<SpendingFields>) => {
      if (id !== undefined) await change(id, fields);
      else await add((newId.current ??= uuidv7(Date.now(), getRandomBytes(10))), fields);
      showSaved(id ?? newId.current!);
    },
    removeOnce: (item: { id: string; name: string }) => remove(item),
    saveStart: async (next: PlanStart) => {
      await store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { start: next } }]);
      showSaved('start');
    },
  };
}

export type OverviewState = ReturnType<typeof useOverview>;

/** The first month of a month or a year, for something new in it. */
export const firstMonthOf = (period: string, start: Month): Month => {
  const first = period.length === 4 ? `${period}-01` : period;
  return first < start && yearOf(start) === yearOf(first) ? start : first;
};
