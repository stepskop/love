import { spendingByMonth, spendingShares, yearOf } from '@love/core';

import { useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { CURRENCY } from '../items/items';
import { YEARS_AHEAD, YEARS_BACK } from '../items/MonthSelect';
import { openForm } from '../items/useForms';
import { onceIn } from '../overview/overview';
import { averageOf, plannedIn, type PlanData } from '../plan/plan';
import { isTaxed } from '../taxes/taxes';
import { writeOpen, type Open } from './open';
import { toGroups, toShares } from './spending';
import { useSpending } from './SpendingProvider';

const NOTHING: PlanData = { streams: [], spending: [], setups: [], uses: [], postponements: [], unreadable: { spending: [], setups: [] } };

/** What the page shows, and what can be done there. */
export function useSpendingPage() {
  const { data, year, now, picked, pick, add: _add, change: _change, remove: _remove, removeCorrection: _removeCorrection, ...rest } = useSpending();
  const all = data ?? NOTHING;
  const { spending: items, streams, uses, unreadable, rates = {} } = all;
  const { wide } = useTheme();
  const { saved } = useFormsContext();
  const plan = { currency: CURRENCY, rates, spending: items };
  const months = spendingByMonth(plan, yearOf(picked));
  const planned = plannedIn(all, picked);
  return {
    ...rest,
    wide,
    now,
    loaded: data !== undefined,
    unreadable: unreadable.spending,
    taxed: isTaxed(uses),
    hasIncome: streams.some((stream) => stream.items.length > 0),
    picked,
    onPick: pick,
    onYear: (year: number) => pick(`${year}${picked.slice(4)}`),
    firstYear: year - YEARS_BACK,
    lastYear: year + YEARS_AHEAD,
    /** Of the year of the picked month. */
    months,
    shares: toShares(spendingShares(plan, yearOf(picked))),
    /** In the picked month. */
    paid: months.find(({ month }) => month === picked)!,
    once: onceIn(items, picked, { from: picked, to: picked }),
    planned,
    groups: toGroups(items, planned, picked),
    /** Of the planned year, also when another month is picked. */
    average: averageOf(all, year),
    saved,
    onOpen: (open: Open) => openForm('/expenses', writeOpen(open)),
  };
}

export type SpendingPageState = ReturnType<typeof useSpendingPage>;
