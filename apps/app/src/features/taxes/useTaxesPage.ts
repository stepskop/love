import { NO_TAXES } from '@love/core';
import { router } from 'expo-router';

import { today } from '../../data/today';
import { useFormsContext } from '../items/FormsProvider';
import { openForm } from '../items/useForms';
import { attempt } from '../plan/plan';
import { writeOpen, type Open } from './open';
import { NO_SETUP, paymentsFrom, periodIn, periodsOf, taxesIn, type Invoice, type Period } from './taxes';
import { useTaxes } from './TaxesProvider';

type Taxes = Pick<ReturnType<typeof useTaxes>, 'data' | 'year' | 'now'>;

/** Every period, the one that the page is about, and how to find the taxes of one. */
export function periodsIn({ data, year, now }: Taxes) {
  const all = periodsOf(data?.uses ?? []);
  return {
    all,
    // The month that the page is about is later than now in December.
    current: periodIn(all, now > `${year}-01` ? now : `${year}-01`),
    setupIn: ({ setupId }: Period) => (setupId === NO_TAXES ? NO_SETUP : data?.setups.find(({ id }) => id === setupId)),
  };
}

/** What the wide and the narrow layout have in common. `from` is the first month of another period that is shown. */
export function useTaxesPage(from: string | undefined) {
  const { data, year, now, error, problem, removed, undo } = useTaxes();
  const { saved } = useFormsContext();
  const { all, current, setupIn } = periodsIn({ data, year, now });
  const paramsOf = (one: Period): Record<string, string> => (one.from !== current?.from ? { from: one.from } : {});

  const shown = (one: Period) => {
    const setup = setupIn(one);
    // Taxes from a newer version of the app have only a name.
    const name = setup?.name ?? (data?.unreadable.setups.find(({ id }) => id === one.setupId)?.name || 'Taxes');
    return { ...one, setup, name, ...(setup && data && { numbers: taxesIn(one, setup, data, year) }) };
  };

  return {
    error,
    problem,
    removed,
    undo,
    data,
    year,
    current: current && shown(current),
    others: all.filter((one) => one !== current).map(shown),
    /** What is paid next. A mistake in the taxes is shown with their numbers. */
    payments: (data && attempt(() => paymentsFrom(data, today())).result) ?? [],
    /** The first month of the period that is unfolded. */
    unfolded: from,
    saved,
    /** Opens a form of a period. */
    onOpen: (one: Period, next: Open) => openForm('/taxes', writeOpen(next), paramsOf(one)),
    /** Opens the form that postpones parts of an invoice. */
    openInvoice: ({ streamId, month }: Invoice) => openForm('/taxes', writeOpen({ what: 'postpone', streamId, month })),
    /** Unfolds another period, or folds it. */
    show: (one: Period | undefined) => router.setParams({ from: one?.from }),
  };
}

export type TaxesPageState = ReturnType<typeof useTaxesPage>;
export type ShownPeriod = TaxesPageState['others'][number];
