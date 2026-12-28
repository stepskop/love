import type { ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { FormCard } from '../items/FormCard';
import { useForms, type Param } from '../items/useForms';
import { yearOfSpending, type PlanData } from '../plan/plan';
import { isTaxed } from '../taxes/taxes';
import { readOpen, writeOpen, type Open } from './open';
import { toSections } from './spending';
import { SpendingForm } from './SpendingForm';
import { useSpending } from './SpendingProvider';

const NOTHING: PlanData = { streams: [], spending: [], setups: [], uses: [], postponements: [], unreadable: { spending: [], setups: [] } };

/** What the wide and the narrow layout have in common. */
export function useSpendingPage(address: string | undefined, param: Param) {
  const { data, year, now, add, change, remove, ...rest } = useSpending();
  const { spending: items, streams, uses, unreadable } = data ?? NOTHING;
  const { wide } = useTheme();
  const { move, onOpen, create, saved, showSaved } = useForms<Open>('/spending', param, writeOpen);
  const open = readOpen(address);

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open) return undefined;
    const item = open.what === 'item' ? items.find(({ id }) => id === open.id) : undefined;
    if (open.what === 'item' && !item) return { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };
    const group = open.what === 'new' ? open.group : undefined;
    // The phone has it over the form already.
    const title = item?.name ?? (group === undefined ? 'New one-time spending' : `New in ${group}`);
    return {
      title,
      content: (
        <FormCard>
          <SpendingForm
            key={writeOpen(open)}
            item={item}
            group={group}
            year={year}
            now={now}
            title={wide ? (item ? `Editing ${item.name}` : title) : undefined}
            onSave={async (fields) => {
              if (item) await change(item.id, fields);
              showSaved(item?.id ?? (await create(open, (id) => add(id, fields))));
            }}
            onRemove={item && (() => remove(item))}
            onClose={() => move(undefined)}
          />
        </FormCard>
      ),
    };
  };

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
    open,
    saved,
    onOpen,
    close: () => onOpen(undefined),
    form: form(),
  };
}

export type SpendingPageState = ReturnType<typeof useSpendingPage>;
