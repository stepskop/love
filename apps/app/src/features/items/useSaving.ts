import { useEffect, useState } from 'react';

import { messageOf } from '../../data/StoreProvider';

/** What small forms have in common: they say when they have unsaved changes, and why something wasn't saved. */
export function useSaving(unsaved: boolean, onChanged: (unsaved: boolean) => void) {
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEffect(() => onChanged(unsaved), [unsaved]);

  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setProblem(`${failed} ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    /** Save was pressed, so mistakes are shown. */
    tried,
    problem,
    /** Nothing is saved while `ready` is false. */
    save: (ready: boolean, action: () => Promise<void>) => {
      setTried(true);
      if (ready) void run(action, 'This was not saved.');
    },
    remove: (action: () => Promise<void>) => void run(action, 'This was not removed.'),
  };
}
