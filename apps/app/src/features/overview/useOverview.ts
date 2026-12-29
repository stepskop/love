import { planYear, SETTINGS_ID, uuidv7, yearOf, type Month, type PlanStart } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { plannedInvoices } from '../invoices/invoices';
import { useInvoiceData } from '../invoices/useInvoiceData';
import { useFormsContext } from '../items/FormsProvider';
import { withRate, type PlanData } from '../plan/plan';
import type { SpendingFields } from '../spending/SpendingForm';
import { useSpending } from '../spending/SpendingProvider';
import { chosenPeriod, investedIn, onceIn, overviewOf, spanOf, startOf, type RangeName, type Span } from './overview';

/** What is being edited: one-time spending, by id or new, or what free money starts from. */
export type Editing = { what: 'once'; id?: string } | { what: 'start' };

/** What the wide and the narrow layout have in common. */
export function useOverview(saved: PlanData) {
  const store = useStore();
  const { now: connected } = useApps();
  const portfolio = connectedTo('trading212', connected)?.data;
  const invoicing = connectedTo('fakturoid', connected)?.data;
  const { data: ofInvoices } = useInvoiceData();
  const invoices = useMemo(() => (invoicing && ofInvoices ? plannedInvoices(invoicing, ofInvoices.streams, ofInvoices.items) : []), [invoicing, ofInvoices]);
  const data = useMemo(() => withRate(saved, portfolio), [saved, portfolio]);
  const { add, change, remove, ...messages } = useSpending();
  const day = today();
  const now = day.slice(0, 7);
  const year = planYear(day);
  const [range, setRange] = useState<RangeName>('year');
  const [custom, setCustom] = useState<Span>(() => spanOf('year', year, now));
  const [picked, setPicked] = useState<string>();
  const [pointed, setPointed] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  const { leave, saved: justSaved, showSaved } = useFormsContext();
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const newId = useRef<string>(undefined);

  const span = range === 'custom' ? custom : spanOf(range, year, now);
  const overview = useMemo(() => overviewOf(data, span, year, day, invoices), [data, span.from, span.to, year, day, invoices]);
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
        if (next === 'custom') setCustom(span); // What is shown now, to change from there.
        setRange(next);
      }),
    onCustom: (part: Partial<Span>) => leaving(() => setCustom({ ...custom, ...part })),
    /** What the page shows: the period under the mouse, else the chosen one. */
    period,
    chosen,
    /** Pointing at a column shows it until the mouse leaves. */
    onPoint: (at: string, inside: boolean) => setPointed((before) => (inside ? at : before === at ? undefined : before)),
    onPick: (next: string) => leaving(() => setPicked(next)),
    once: period && overview.shown ? onceIn(data.spending, period.period, overview.shown) : [],
    portfolio,
    invoicing,
    /** Today. */
    day,
    /** At the end of what is shown. */
    invested: period && investedIn(data, portfolio, period.period, overview.shown, day),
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
