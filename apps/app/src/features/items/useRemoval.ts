import type { Edit } from '@love/core';
import { useCallback, useMemo, useRef } from 'react';

import { useStore } from '../../data/StoreProvider';
import { useNotices } from '../notice/NoticeProvider';

/** Removes at once, and offers to undo it at the bottom of the screen. */
export function useRemoval() {
  const store = useStore();
  const { showRemoved } = useNotices();
  const takeBack = useRef<() => void>(undefined);

  /** For a removal that changes other things too. `back` undoes all of it. */
  const removeWith = useCallback(
    async (name: string, edits: Edit[], back: Edit[]) => {
      await store.save(edits);
      takeBack.current = showRemoved({ name, undo: async () => void (await store.save(back)) });
    },
    [store, showRemoved],
  );
  const remove = useCallback(
    (name: string, edits: Edit[]) =>
      removeWith(
        name,
        edits.map((edit) => ({ ...edit, deleted: true })),
        edits.map((edit) => ({ ...edit, deleted: false })),
      ),
    [removeWith],
  );
  /** When undoing would also undo something newer. */
  const forget = useCallback(() => takeBack.current?.(), []);

  return useMemo(() => ({ remove, removeWith, forget }), [remove, removeWith, forget]);
}
