import { uuidv7 } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef } from 'react';

import { useTheme } from '../../ui';
import { useFormsContext } from './FormsProvider';

/** `open` on a page with a list, `item` on the phone's own screen for the form. */
export type Param = 'open' | 'item';

/**
 * Opens and closes forms by changing the address, so that the back button and a reload work.
 * `Open` says what is open, and `write` turns it into text for the address. `params` is what else is
 * in the address.
 */
export function useForms<Open>(page: '/income' | '/spending' | '/taxes', param: Param, write: (open: Open) => string, params: Record<string, string> = {}) {
  const { wide } = useTheme();
  const { leave, saved, showSaved } = useFormsContext();
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const ids = useRef(new Map<string, string>());

  /** For the form itself, which moves without asking. */
  const move = (next: Open | undefined, others = params) => {
    // On a wide screen only the address changes, so the list stays and its lines can move. On the phone, the
    // form slides in as a new screen. What isn't in `others` is taken away, because the rest of the address stays.
    if (wide && (next !== undefined || param === 'open')) return router.setParams({ from: undefined, ...others, [param]: next && write(next) });
    const list = { pathname: page, params: others };
    if (next === undefined) return wide ? router.replace(list) : router.dismissTo(list);
    return router.push({ pathname: `${page}/[item]`, params: { ...others, item: write(next) } });
  };

  return {
    move,
    saved,
    showSaved,
    /** For everything outside the form. */
    onOpen: (next: Open | undefined, others = params) => leave(() => move(next, others), true),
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
