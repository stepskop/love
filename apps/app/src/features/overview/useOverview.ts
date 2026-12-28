import { planYear, SETTINGS_ID, uuidv7, yearOf, type Month, type PlanStart } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { useMemo, useRef, useState } from 'react';

import { useStore } from '../../data/StoreProvider';
import { today } from '../../data/today';
import type { PlanData } from '../plan/plan';
import type { SpendingFields } from '../spending/SpendingForm';
import { useSpending } from '../spending/SpendingProvider';
import { chosenPeriod, onceIn, overviewOf, spanOf, startOf, type RangeName, type Span } from './overview';

/** What is being edited: one-time spending, by id or new, or what free money starts from. */
export type Editing = { what: 'once'; id?: string } | { what: 'start' };

/** What the wide and the narrow layout have in common. */
export function useOverview(data: PlanData) {
  const store = useStore();
  const { add, change, remove, ...messages } = useSpending();
  const day = today();
  const now = day.slice(0, 7);
  const year = planYear(day);
  const [range, setRange] = useState<RangeName>('year');
  const [custom, setCustom] = useState<Span>(() => spanOf('year', year, now));
  const [picked, setPicked] = useState<string>();
  const [editing, setEditing] = useState<Editing>();
  const [notice, setNotice] = useState<string>();
  const unsaved = useRef(false);
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const newId = useRef<string>(undefined);

  const span = range === 'custom' ? custom : spanOf(range, year, now);
  const overview = useMemo(() => overviewOf(data, span, year, day), [data, span.from, span.to, year, day]);
  const start = startOf(data, year);
  const period = chosenPeriod(overview.periods, picked, now);

  const edit = (next: Editing | undefined) => {
    unsaved.current = false;
    newId.current = undefined;
    setNotice(undefined);
    setEditing(next);
  };
  /** Nothing outside a form closes it while it has unsaved changes. */
  const leaving = (go: () => void) => {
    if (unsaved.current) return setNotice('Save or cancel your changes first.');
    edit(undefined);
    go();
  };

  return {
    ...messages,
    data,
    year,
    now,
    overview,
    start,
    range,
    custom,
    onRange: (next: RangeName) =>
      leaving(() => {
        if (next === 'custom') setCustom(span); // What is shown now, to change from there.
        setRange(next);
      }),
    onCustom: (part: Partial<Span>) => leaving(() => setCustom({ ...custom, ...part })),
    period,
    onPick: (next: string) => leaving(() => setPicked(next)),
    once: period ? onceIn(data.spending, period.period, span.from > start.month ? span.from : start.month) : [],
    editing,
    notice,
    onEdit: (next: Editing) => leaving(() => edit(next)),
    close: () => edit(undefined),
    onChanged: (changed: boolean) => {
      unsaved.current = changed;
      if (!changed) setNotice(undefined);
    },
    saveOnce: async (id: string | undefined, fields: Partial<SpendingFields>) => {
      if (id !== undefined) await change(id, fields);
      else await add((newId.current ??= uuidv7(Date.now(), getRandomBytes(10))), fields);
      edit(undefined);
    },
    removeOnce: async (item: { id: string; name: string }) => {
      await remove(item);
      edit(undefined);
    },
    saveStart: async (next: PlanStart) => {
      await store.save([{ kind: 'settings', id: SETTINGS_ID, fields: { start: next } }]);
      edit(undefined);
    },
  };
}

export type OverviewState = ReturnType<typeof useOverview>;

/** The first month of a month or a year, for something new in it. */
export const firstMonthOf = (period: string, start: Month): Month => {
  const first = period.length === 4 ? `${period}-01` : period;
  return first < start && yearOf(start) === yearOf(first) ? start : first;
};
