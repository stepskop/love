import type { ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { useForms, type Param } from '../items/useForms';
import { IncomeForm } from './IncomeForm';
import { useIncome } from './IncomeProvider';
import { yearTotals } from './income';
import { readOpen, writeOpen, type Open } from './open';
import { StreamForm } from './StreamForm';

/** What the wide and the narrow layout have in common. */
export function useIncomePage(address: string | undefined, param: Param) {
  const income = useIncome();
  const { streams = [], year, now, saveItem, saveStream, removeItem, removeStream } = income;
  const { wide } = useTheme();
  const { move, onOpen, create, saved, showSaved } = useForms<Open>('/income', param, writeOpen);

  const items = streams.flatMap((stream) => stream.items.map((item) => ({ stream, item })));
  const open = readOpen(address);
  const onClose = () => move(undefined);

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open) return undefined;
    const key = writeOpen(open);
    const gone = { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };

    if (open.what === 'stream') {
      const stream = streams.find((one) => one.id === open.id);
      if (open.id !== undefined && !stream) return gone;
      return {
        title: stream?.name ?? 'New stream',
        content: (
          <StreamForm
            key={key}
            stream={stream}
            onSave={async (fields) => {
              if (stream) await saveStream(stream.id, fields);
              showSaved(stream?.id ?? (await create(open, (id) => saveStream(id, fields))));
            }}
            onRemove={stream && (() => removeStream(stream))}
            onClose={onClose}
          />
        ),
      };
    }

    const found = open.what === 'item' ? items.find(({ item }) => item.id === open.id) : undefined;
    const stream = found?.stream ?? (open.what === 'new-item' ? streams.find((one) => one.id === open.streamId) : undefined);
    if (!stream) return gone;
    const item = found?.item;
    return {
      title: item?.name ?? 'New income or deduction',
      content: (
        <IncomeForm
          key={key}
          item={item}
          year={year}
          now={now}
          paidAfter={stream.paidAfter}
          // The phone has the name over the form already.
          title={wide ? (item ? `Editing ${item.name}` : 'New income or deduction') : undefined}
          onSave={async (fields) => {
            if (item) await saveItem(item.id, fields);
            showSaved(item?.id ?? (await create(open, (id) => saveItem(id, { ...fields, streamId: stream.id }))));
          }}
          onRemove={item && (() => removeItem(item))}
          onClose={onClose}
        />
      ),
    };
  };

  // On a wide screen a form opens where its line is. This one has no line, because it is new or it was removed.
  const alone =
    open &&
    !(open.what === 'stream' ? streams.some(({ id }) => id === open.id) : open.what === 'new-item' ? streams.some(({ id }) => id === open.streamId) : items.some(({ item }) => item.id === open.id));

  return {
    ...income,
    streams: streams.map((stream) => ({ ...stream, ...yearTotals([stream], year) })),
    alone,
    loaded: income.streams !== undefined, open,
    saved,
    onOpen,
    close: () => onOpen(undefined),
    form: form(),
    totals: yearTotals(streams, year),
  };
}

export type IncomePageState = ReturnType<typeof useIncomePage>;
