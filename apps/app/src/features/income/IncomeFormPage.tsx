import { addMonths } from '@love/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Gone } from '../items/FormWindow';
import { useFormsContext } from '../items/FormsProvider';
import { useForm } from '../items/useForms';
import { IncomeForm } from './IncomeForm';
import { arrivesIn, shownIn } from './income';
import { useIncome } from './IncomeProvider';
import { readOpen } from './open';
import { StreamForm } from './StreamForm';

/** The form of a stream or an item, over the list. */
export function IncomeFormPage() {
  const { item: address = '' } = useLocalSearchParams<{ item: string }>();
  const { streams, postponements, year, now, picked, pick, saveItem, saveStream, removeItem, removeStream } = useIncome();
  const { showSaved } = useFormsContext();
  const { close, create, work, steady } = useForm('/income', address);
  const [payer, setPayer] = useState<string>();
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
  const stream = found?.stream ?? (open.what === 'new-item' ? streams.find((one) => one.id === open.streamId) : undefined) ?? (open.what === 'new-once' ? (streams.find((one) => one.id === payer) ?? shownIn(streams, postponements, picked)[0] ?? streams[0]) : undefined);
  if (!stream) return steady(<Gone onClose={() => close()} />);
  const item = found?.item;
  return steady(
    <IncomeForm
      key={address}
      item={item}
      year={year}
      now={now}
      paidAfter={stream.paidAfter}
      first={open.what === 'new-once' ? 'once' : undefined}
      month={addMonths(picked, -stream.paidAfter)}
      payer={open.what === 'new-once' && streams.length > 1 ? { id: stream.id, all: streams, onChange: setPayer } : undefined}
      title={item?.name ?? 'New pay or deduction'}
      onSave={work(async (fields) => {
        const id = item?.id ?? (await create((id) => saveItem(id, { ...fields, streamId: stream.id })));
        if (item) await saveItem(id, fields);
        const { schedule } = { ...item, ...fields };
        // So that it can be seen. It can be in another month than the one that is shown.
        if (schedule?.kind === 'once') pick(arrivesIn({ id, schedule }, stream, postponements, picked));
        showSaved(id);
      })}
      onRemove={item && work(() => removeItem(item))}
      onClose={() => close()}
    />,
  );
}
