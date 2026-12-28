import { useRef, useState, type ReactNode } from 'react';

import { Text, useTheme } from '../../ui';
import { newId, useIncome } from './IncomeProvider';
import { yearTotals } from './income';
import { ItemForm } from './ItemForm';
import { readOpen, show, writeOpen, type Open, type Param } from './open';
import { StreamForm } from './StreamForm';

/** What the wide and the narrow layout have in common. */
export function useIncomePage(address: string | undefined, param: Param) {
  const income = useIncome();
  const { streams = [], year, now, saveItem, saveStream, removeItem, removeStream } = income;
  const { wide } = useTheme();
  const unsaved = useRef(false);
  const [notice, setNotice] = useState<string>();
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const ids = useRef(new Map<string, string>());

  const items = streams.flatMap((stream) => stream.items.map((item) => ({ stream, item })));
  const first = items[0]?.item.id;
  // Beside the list there is always something open.
  const open = readOpen(address) ?? (wide && first !== undefined ? ({ what: 'item', id: first } as const) : undefined);

  const move = (next: Open | undefined) => {
    unsaved.current = false;
    setNotice(undefined);
    show(next, wide, param);
  };
  /** For everything outside the form. The form itself moves without asking. */
  const onOpen = (next: Open | undefined) => {
    if (unsaved.current) return setNotice('Save or cancel your changes first.');
    move(next);
  };
  const shared = {
    notice,
    onChanged: (changed: boolean) => {
      unsaved.current = changed;
      if (!changed) setNotice(undefined);
    },
  };

  const form = (): { title: string; content: ReactNode } | undefined => {
    if (!open) return undefined;
    const key = writeOpen(open);
    const idFor = () => {
      const id = ids.current.get(key) ?? newId();
      ids.current.set(key, id);
      return id;
    };
    const gone = { title: 'Not here any more', content: <Text color="inkSoft">This was removed, maybe on another device.</Text> };

    if (open.what === 'stream') {
      const stream = streams.find((one) => one.id === open.id);
      if (open.id !== undefined && !stream) return gone;
      return {
        title: stream?.name ?? 'New stream',
        content: (
          <StreamForm
            key={key}
            {...shared}
            stream={stream}
            onCancel={() => move(undefined)}
            onSave={async (fields) => {
              const id = stream?.id ?? idFor();
              await saveStream(id, fields);
              ids.current.delete(key);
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
        <ItemForm
          key={key}
          {...shared}
          item={item}
          year={year}
          now={now}
          paidAfter={stream.paidAfter}
          onCancel={() => {
            if (!wide || !item) move(undefined);
          }}
          onSave={async (fields) => {
            const id = item?.id ?? idFor();
            await saveItem(id, item ? fields : { ...fields, streamId: stream.id });
            ids.current.delete(key);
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
