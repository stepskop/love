import { useLocalSearchParams } from 'expo-router';

import { Gone } from '../items/FormWindow';
import { useFormsContext } from '../items/FormsProvider';
import { useForm } from '../items/useForms';
import { readOpen } from './open';
import { SpendingForm } from './SpendingForm';
import { useSpending } from './SpendingProvider';

/** The form of an item, over the list. */
export function SpendingFormPage() {
  const { item: address = '' } = useLocalSearchParams<{ item: string }>();
  const { data, year, now, add, change, remove } = useSpending();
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
      year={year}
      now={now}
      title={item?.name ?? (group === undefined ? 'New one-time expense' : `New in ${group}`)}
      onSave={work(async (fields) => {
        if (item) await change(item.id, fields);
        showSaved(item?.id ?? (await create((id) => add(id, fields))));
      })}
      onRemove={item && work(() => remove(item))}
      onClose={() => close()}
    />,
  );
}
