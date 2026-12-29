import { useFormsContext } from '../items/FormsProvider';
import { openForm } from '../items/useForms';
import { useIncome } from './IncomeProvider';
import { yearTotals } from './income';
import { writeOpen, type Open } from './open';

/** What the wide and the narrow layout have in common. */
export function useIncomePage() {
  const income = useIncome();
  const { streams = [], year } = income;
  const { saved } = useFormsContext();
  return {
    ...income,
    streams: streams.map((stream) => ({ ...stream, ...yearTotals([stream], year) })),
    loaded: income.streams !== undefined,
    saved,
    onOpen: (open: Open) => openForm('/income', writeOpen(open)),
    totals: yearTotals(streams, year),
  };
}

export type IncomePageState = ReturnType<typeof useIncomePage>;
