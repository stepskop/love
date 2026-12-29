import { uuidv7 } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { router, useNavigation } from 'expo-router';
import { useRef, type ReactNode } from 'react';

type ListPage = '/income' | '/invoices' | '/expenses' | '/taxes';

/** Opens a form over its list. It has its own address, so that the back button and a reload work. */
export const openForm = (page: ListPage, item: string, params: Record<string, string> = {}) => router.push({ pathname: `${page}/[item]`, params: { ...params, item } });

/** What the screens of all forms have in common. `address` is what they are about. */
export function useForm(page: ListPage, address: string) {
  // Made when the form opens. If a save fails and is tried again, it is still one item.
  const id = useRef<string>(undefined);
  const shown = useRef<{ address: string; form: ReactNode }>(undefined);
  const working = useRef(false);
  const navigation = useNavigation();
  return {
    /** Back to the list, which stays as it was, or gets `params` in its address. */
    close: (params?: Record<string, string>) => {
      const list = navigation.getState()?.routes.at(-2);
      // A list under a form that was opened directly has the address of the form too.
      router.dismissTo({ pathname: page, params: { ...(params ?? list?.params), item: undefined } });
    },
    /** Saves something new. */
    create: async (save: (id: string) => Promise<void>) => {
      id.current ??= uuidv7(Date.now(), getRandomBytes(10));
      await save(id.current);
      return id.current;
    },
    /** Around saving and removing. After that the form closes, or it stays when it didn't work. */
    work: <A extends unknown[]>(action: (...args: A) => Promise<void>) => async (...args: A) => {
      working.current = true;
      try {
        await action(...args);
      } catch (error) {
        working.current = false;
        throw error;
      }
    },
    /** What the form is about can be gone, or have another name, before the form has closed. Until then it stays as it was. */
    steady: (form: ReactNode) => {
      if (working.current && shown.current?.address === address) return shown.current.form;
      shown.current = { address, form };
      return form;
    },
  };
}
