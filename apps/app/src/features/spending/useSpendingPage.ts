import { useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { openForm } from '../items/useForms';
import { yearOfSpending, type PlanData } from '../plan/plan';
import { isTaxed } from '../taxes/taxes';
import { writeOpen, type Open } from './open';
import { toSections } from './spending';
import { useSpending } from './SpendingProvider';

const NOTHING: PlanData = { streams: [], spending: [], setups: [], uses: [], postponements: [], unreadable: { spending: [], setups: [] } };

/** What the wide and the narrow layout have in common. */
export function useSpendingPage() {
  const { data, year, now: _, add: _add, change: _change, remove: _remove, ...rest } = useSpending();
  const { spending: items, streams, uses, unreadable } = data ?? NOTHING;
  const { wide } = useTheme();
  const { saved } = useFormsContext();
  const spending = yearOfSpending(data ?? NOTHING, year);
  return {
    ...rest,
    wide,
    year,
    loaded: data !== undefined,
    unreadable: unreadable.spending,
    taxed: isTaxed(uses),
    hasIncome: streams.some((stream) => stream.items.length > 0),
    spending,
    sections: toSections(items, spending, year),
    saved,
    onOpen: (open: Open) => openForm('/expenses', writeOpen(open)),
  };
}

export type SpendingPageState = ReturnType<typeof useSpendingPage>;
