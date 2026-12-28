import { uuidv7 } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { useTheme } from '../../ui';

/** `open` on a page with a list, `item` on the phone's own screen for the form. */
export type Param = 'open' | 'item';

/**
 * Opens forms by changing the address, so that the back button and a reload work, and keeps one with
 * unsaved changes open. `Open` says what is open, and `write` turns it into text for the address.
 * `params` is what else is in the address.
 */
export function useForms<Open>(page: '/income' | '/spending' | '/taxes/setups', param: Param, write: (open: Open) => string, params: Record<string, string> = {}) {
  const { wide } = useTheme();
  const unsaved = useRef(false);
  const [notice, setNotice] = useState<string>();
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const ids = useRef(new Map<string, string>());

  /** For the form itself, which moves without asking. */
  const move = (next: Open | undefined, others = params) => {
    unsaved.current = false;
    setNotice(undefined);
    const list = { pathname: page, params: others };
    if (next === undefined) return wide ? router.replace(list) : router.dismissTo(list);
    // On a wide screen only the address changes. On the phone, the form slides in as a new screen.
    if (wide) return router.setParams({ ...others, [param]: write(next) });
    return router.push({ pathname: `${page}/[item]`, params: { ...others, item: write(next) } });
  };

  return {
    move,
    /** For everything outside the form. */
    onOpen: (next: Open | undefined, others = params) => {
      if (unsaved.current) return setNotice('Save or cancel your changes first.');
      move(next, others);
    },
    /** For the form. */
    guard: {
      notice,
      onChanged: (changed: boolean) => {
        unsaved.current = changed;
        if (!changed) setNotice(undefined);
      },
    },
    /** Saves something new. */
    create: async (open: Open, save: (id: string) => Promise<void>) => {
      const key = write(open);
      const id = ids.current.get(key) ?? uuidv7(Date.now(), getRandomBytes(10));
      ids.current.set(key, id);
      await save(id);
      ids.current.delete(key);
      return id;
    },
  };
}
