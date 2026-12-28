import { useLocalSearchParams } from 'expo-router';

import { Gone } from '../items/FormWindow';
import { useFormsContext } from '../items/FormsProvider';
import { useForm } from '../items/useForms';
import { IncomeForm } from './IncomeForm';
import { useIncome } from './IncomeProvider';
import { readOpen } from './open';
import { StreamForm } from './StreamForm';

/** The form of a stream or an item, over the list. */
export function IncomeFormPage() {
  const { item: address = '' } = useLocalSearchParams<{ item: string }>();
  const { streams, year, now, saveItem, saveStream, removeItem, removeStream } = useIncome();
  const { showSaved } = useFormsContext();
  const { close, create, work, steady } = useForm('/income', address);
  const open = readOpen(address);
  if (!streams || !open) return null;

  if (open.what === 'stream') {
    const stream = streams.find((one) => one.id === open.id);
    if (open.id !== undefined && !stream) return steady(<Gone onClose={() => close()} />);
    return steady(
      <StreamForm
        key={address}
        stream={stream}
        onSave={work(async (fields) => {
          if (stream) await saveStream(stream.id, fields);
          showSaved(stream?.id ?? (await create((id) => saveStream(id, fields))));
        })}
        onRemove={stream && work(() => removeStream(stream))}
        onClose={() => close()}
      />,
    );
  }

  const found = open.what === 'item' ? streams.flatMap((stream) => stream.items.map((item) => ({ stream, item }))).find(({ item }) => item.id === open.id) : undefined;
  const stream = found?.stream ?? (open.what === 'new-item' ? streams.find((one) => one.id === open.streamId) : undefined);
  if (!stream) return steady(<Gone onClose={() => close()} />);
  const item = found?.item;
  return steady(
    <IncomeForm
      key={address}
      item={item}
      year={year}
      now={now}
      paidAfter={stream.paidAfter}
      title={item?.name ?? 'New pay or deduction'}
      onSave={work(async (fields) => {
        if (item) await saveItem(item.id, fields);
        showSaved(item?.id ?? (await create((id) => saveItem(id, { ...fields, streamId: stream.id }))));
      })}
      onRemove={item && work(() => removeItem(item))}
      onClose={() => close()}
    />,
  );
}
