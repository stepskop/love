import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { SendAway } from '../../ui';
import { messageOf } from '../../data/StoreProvider';
import { useFormsContext, type UnsavedForm } from './FormsProvider';

interface Saving {
  unsaved: boolean;
  /** Missing while something in the form is wrong. */
  save: (() => Promise<void>) | undefined;
  /** Save was pressed while something is wrong. */
  onWrong?(): void;
  /** After saving, removing and Cancel. `saved` is false when the changes are thrown away. */
  onClose(saved: boolean): void;
  /** Leaving asks only whether to discard it. */
  onlyDiscard?: boolean;
}

/**
 * How every form saves, removes and closes. While something isn't saved, leaving the form in any way
 * asks first. Closing the browser tab does too, with the browser's own question.
 */
export function useSaving({ unsaved, save, onWrong, onClose: closed, onlyDiscard }: Saving) {
  const { add, leave } = useFormsContext();
  const navigation = useNavigation();
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [mistakes, setMistakes] = useState(0);
  const running = useRef(false);
  const work = useRef<Promise<boolean>>(undefined);

  const mine = useRef<UnsavedForm>(undefined);

  // Saved first and then closed, so the list under it already changes while its window leaves.
  const sendAway = useRef<SendAway>(undefined);
  const away = (then: () => void) => (sendAway.current ? sendAway.current(then) : then());
  const onClose = (saved: boolean) => away(() => closed(saved));

  // The back button, the back gesture, and links that close this screen.
  const allow = usePreventRemove(unsaved, ({ repeat }) => leave(repeat, true, mine.current));

  const run = async (action: () => Promise<void>, failed: string): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    try {
      await action();
      setProblem(undefined);
      return true;
    } catch (error) {
      setProblem(`${failed} ${messageOf(error)}`);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const trySave = async (): Promise<boolean> => {
    setTried(true);
    if (!save) {
      onWrong?.();
      setMistakes((count) => count + 1);
      return false;
    }
    const saved = await run(save, 'This was not saved.');
    if (saved) setTried(false);
    return saved;
  };

  const close = (saved: boolean) => {
    if (mine.current) mine.current.release();
    onClose(saved);
  };
  const closeAfter = (done: boolean) => {
    if (done) close(true);
    return done;
  };

  /** Lets the provider wait for it, so that the next form opens after this one closed. */
  const start = async (action: () => Promise<boolean>) => {
    if (running.current) return;
    const promise = action();
    work.current = promise;
    await promise;
    if (work.current === promise) work.current = undefined;
  };

  // What the provider calls is always from the last render.
  const last = useRef({ trySave, allow, onClose });
  last.current = { trySave, allow, onClose };
  const held = unsaved || busy;
  useEffect(() => {
    if (!held) return;
    const form: UnsavedForm = {
      here: () => navigation.isFocused(),
      working: () => work.current,
      save: () => last.current.trySave(),
      release: () => {
        remove();
        last.current.allow();
      },
      close: (saved) => last.current.onClose(saved),
      onlyDiscard,
    };
    const remove = add(form);
    mine.current = form;
    return () => {
      remove();
      mine.current = undefined;
    };
  }, [held]);

  return {
    busy,
    /** For its window, if it has one. */
    sendAway,
    /** Save was pressed, so mistakes are shown. */
    tried,
    problem,
    save: () => start(async () => closeAfter(await trySave())),
    remove: (action: () => Promise<void>) => start(async () => closeAfter(await run(action, 'This was not removed.'))),
    /** Closes without a question. */
    cancel: () => close(false),
    /** Closes, and asks first when something isn't saved. With `to`, it goes there instead of where closing goes. */
    leave: (to?: () => void) => {
      const go = () => (to ? away(to) : last.current.onClose(false));
      if (mine.current) leave(go, true, mine.current);
      else go();
    },
    /** How often Save was pressed while something is wrong. */
    mistakes,
    /** For what is saved at once, without the Save button. */
    now: (action: () => Promise<void>) => void start(() => run(action, 'This was not saved.')),
  };
}

export type SavingForm = Pick<ReturnType<typeof useSaving>, 'busy' | 'sendAway' | 'problem' | 'save' | 'leave' | 'mistakes'>;
