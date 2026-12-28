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
  const { move, onOpen, guard, create } = useForms<Open>('/income', param, writeOpen);

  const items = streams.flatMap((stream) => stream.items.map((item) => ({ stream, item })));
  const first = items[0]?.item.id;
  // Beside the list there is always something open.
  const open = readOpen(address) ?? (wide && first !== undefined ? ({ what: 'item', id: first } as const) : undefined);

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
            {...guard}
            stream={stream}
            onCancel={() => move(undefined)}
            onSave={async (fields) => {
              const id = stream?.id ?? (await create(open, (id) => saveStream(id, fields)));
              if (stream) await saveStream(id, fields);
              // A new stream is of no use without an item, so that is next.
              if (stream) move(undefined);
              else if (wide) move({ what: 'new-item', streamId: id });
              else move(undefined);
            }}
            onRemove={
              stream &&
              (async () => {
                await removeStream(stream);
                move(undefined);
              })
            }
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
          {...guard}
          item={item}
          year={year}
          now={now}
          paidAfter={stream.paidAfter}
          onCancel={() => {
            if (!wide || !item) move(undefined);
          }}
          onSave={async (fields) => {
            const id = item?.id ?? (await create(open, (id) => saveItem(id, { ...fields, streamId: stream.id })));
            if (item) await saveItem(id, fields);
            if (!wide) move(undefined);
            else if (!item) move({ what: 'item', id });
          }}
          onRemove={
            item &&
            (async () => {
              await removeItem(item);
              move(undefined);
            })
          }
        />
      ),
    };
  };

  return { ...income, streams, loaded: income.streams !== undefined, open, onOpen, close: () => onOpen(undefined), form: form(), totals: yearTotals(streams, year) };
}

export type IncomePageState = ReturnType<typeof useIncomePage>;
