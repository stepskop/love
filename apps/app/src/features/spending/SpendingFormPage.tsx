import { isOneTime } from '@love/core';
import { useLocalSearchParams } from 'expo-router';

import { Gone } from '../items/FormWindow';
import { useFormsContext } from '../items/FormsProvider';
import { useForm } from '../items/useForms';
import { readOpen } from './open';
import { monthWith } from './spending';
import { SpendingForm } from './SpendingForm';
import { useSpending } from './SpendingProvider';

/** The form of an item, over the list. */
export function SpendingFormPage() {
  const { item: address = '' } = useLocalSearchParams<{ item: string }>();
  const { data, year, now, picked, pick, add, change, remove } = useSpending();
  const { showSaved } = useFormsContext();
  const { close, create, work, steady } = useForm('/expenses', address);
  const open = readOpen(address);
  if (!data || !open) return null;
  const item = open.what === 'item' ? data.spending.find(({ id }) => id === open.id) : undefined;
  if (open.what === 'item' && !item) return steady(<Gone onClose={() => close()} />);
  const group = open.what === 'new' ? open.group : undefined;
  return steady(
    <SpendingForm
      key={address}
      item={item}
      group={group}
      month={picked}
      year={year}
      now={now}
      onSave={work(async (fields) => {
        if (item) await change(item.id, fields);
        const { schedule, oneTime } = { ...item, ...fields };
        // So that it can be seen. It can be in another month than the one that is shown.
        if (schedule && isOneTime({ schedule, oneTime })) pick(monthWith({ schedule }, picked));
        showSaved(item?.id ?? (await create((id) => add(id, fields))));
      })}
      onRemove={item && work(() => remove(item))}
      onClose={() => close()}
    />,
  );
}
