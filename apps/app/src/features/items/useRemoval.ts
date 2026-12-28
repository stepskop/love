import type { Edit } from '@love/core';
import { useCallback, useMemo, useState } from 'react';

import { messageOf, useStore } from '../../data/StoreProvider';

/** Removes at once, and offers to undo the last one. */
export function useRemoval() {
  const store = useStore();
  const [removed, setRemoved] = useState<{ name: string; back: Edit[] }>();
  const [problem, setProblem] = useState<string>();

  /** For a removal that changes other things too. `back` undoes all of it. */
  const removeWith = useCallback(
    async (name: string, edits: Edit[], back: Edit[]) => {
      await store.save(edits);
      setProblem(undefined);
      setRemoved({ name, back });
    },
    [store],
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
  const forget = useCallback(() => setRemoved(undefined), []);
  const undo = useCallback(async () => {
    if (!removed) return;
    try {
      await store.save(removed.back);
      setRemoved(undefined);
      setProblem(undefined);
    } catch (reason) {
      setProblem(`${removed.name} was not brought back. ${messageOf(reason)}`);
    }
  }, [store, removed]);

  return useMemo(() => ({ remove, removeWith, forget, removed, undo, problem }), [remove, removeWith, forget, removed, undo, problem]);
}
