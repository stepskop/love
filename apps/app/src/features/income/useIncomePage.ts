import { incomeYear, regularIncome, yearOf } from '@love/core';

import { useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { YEARS_AHEAD, YEARS_BACK } from '../items/MonthSelect';
import { openForm } from '../items/useForms';
import { useIncome } from './IncomeProvider';
import { onceIn, regularIn, shownIn } from './income';
import { writeOpen, type Open } from './open';

/** What the page shows, and what can be done there. */
export function useIncomePage() {
  const { streams = [], postponements, plan, year, now, picked, pick, error, removed, undo, problem } = useIncome();
  const { wide } = useTheme();
  const { saved } = useFormsContext();
  const shown = incomeYear(streams, postponements, yearOf(picked));
  const cards = shownIn(streams, postponements, picked).map((stream) => ({ stream, items: regularIn(stream, picked), perMonth: regularIncome(stream, picked) }));
  return {
    wide,
    error,
    removed,
    undo,
    problem,
    plan,
    /** The planned year. The chart can show another one. */
    year,
    now,
    empty: streams.length === 0,
    picked,
    onPick: pick,
    onYear: (year: number) => pick(`${year}${picked.slice(4)}`),
    firstYear: year - YEARS_BACK,
    lastYear: year + YEARS_AHEAD,
    /** The year of the picked month. */
    shown,
    /** In the picked month. */
    paid: shown.months.find(({ month }) => month === picked)!,
    once: onceIn(streams, postponements, picked),
    payers: streams.map(({ id, name }) => ({ id, name, share: shown.toBank > 0 ? shown.streams.get(id)! / shown.toBank : 0 })).filter(({ share }) => share > 0),
    /** With their regular income, as it is planned in the picked month. */
    cards,
    perMonth: cards.reduce((sum, { perMonth }) => sum + perMonth, 0),
    saved,
    onOpen: (open: Open) => openForm('/income', writeOpen(open)),
  };
}

export type IncomePageState = ReturnType<typeof useIncomePage>;
