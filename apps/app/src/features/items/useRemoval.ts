import type { Edit } from '@love/core';
import { useCallback, useMemo, useState } from 'react';

import { messageOf, useStore } from '../../data/StoreProvider';

/** Removes at once, and offers to undo the last one. */
export function useRemoval() {
  const store = useStore();
  const [removed, setRemoved] = useState<{ name: string; edits: Edit[] }>();
  const [problem, setProblem] = useState<string>();

  const remove = useCallback(
    async (name: string, edits: Edit[]) => {
      await store.save(edits.map((edit) => ({ ...edit, deleted: true })));
      setProblem(undefined);
      setRemoved({ name, edits });
    },
    [store],
  );
  const undo = useCallback(async () => {
    if (!removed) return;
    try {
      await store.save(removed.edits.map((edit) => ({ ...edit, deleted: false })));
      setRemoved(undefined);
      setProblem(undefined);
    } catch (reason) {
      setProblem(`${removed.name} was not brought back. ${messageOf(reason)}`);
    }
  }, [store, removed]);

  return useMemo(() => ({ remove, removed, undo, problem }), [remove, removed, undo, problem]);
}
