import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button, Dialog, useTheme } from '../../ui';

/** A form with unsaved changes, or one that is saving. */
export interface UnsavedForm {
  /** Whether it is on the screen that is shown. The other tabs keep their forms. */
  here(): boolean;
  /** What it is saving or removing right now. It ends after the form closed, and says whether that worked. */
  working(): Promise<boolean> | undefined;
  /** Returns whether it was saved. If not, the form says why. */
  save(): Promise<boolean>;
  /** Nothing holds the screen any more. */
  release(): void;
  close(saved: boolean): void;
  /** Saving it does something for someone else, such as creating their account. Then only its own button does it. */
  onlyDiscard?: boolean;
}

interface Forms {
  /**
   * Goes somewhere, and asks first if something isn't saved. `closing` means that `go` itself closes
   * the form. Moving to another tab doesn't. `only` asks about that form, wherever it is.
   */
  leave(go: () => void, closing?: boolean, only?: UnsavedForm): void;
  /** Returns how to take it back. */
  add(form: UnsavedForm): () => void;
  /** The key of what was saved a moment ago. */
  saved?: string;
  showSaved(key: string): void;
}

const Context = createContext<Forms | undefined>(undefined);

/** The question about unsaved changes, and how a window says that it shows it. */
const Question = createContext<{ question: ReactNode; showIn(): () => void }>({ question: null, showIn: () => () => {} });

/** For a window with a form. The question belongs in it, because an iPhone can't open one from the page behind it. */
export function useQuestion(): ReactNode {
  const { question, showIn } = useContext(Question);
  useEffect(showIn, [showIn]);
  return question;
}

export function useFormsContext(): Forms {
  const forms = useContext(Context);
  if (!forms) throw new Error('This is outside of FormsProvider.');
  return forms;
}

const SAVED_FOR_MS = 4_000;

/** Knows what isn't saved yet, asks about it before it would be lost, and remembers what was just saved. */
export function FormsProvider({ children }: { children: ReactNode }) {
  const { phone } = useTheme();
  const unsaved = useRef(new Set<UnsavedForm>());
  const [leaving, setLeaving] = useState<{ go: () => void; closing: boolean; forms: UnsavedForm[] }>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const leave = useCallback((go: () => void, closing = false, only?: UnsavedForm) => {
    const forms = only ? [only] : [...unsaved.current].filter((form) => form.here());
    const working = forms.map((form) => form.working()).filter((work) => work !== undefined);
    if (working.length > 0) {
      // Save was pressed already, so there is nothing to ask. After a problem, the form stays and shows it.
      // With `only`, the person was leaving the form, and by then it closed itself.
      void Promise.all(working).then((done) => {
        if (done.every(Boolean) && !only) leave(go, closing);
      });
    } else if (forms.length > 0) setLeaving({ go, closing, forms });
    else go();
  }, []);
  const add = useCallback((form: UnsavedForm) => {
    unsaved.current.add(form);
    return () => void unsaved.current.delete(form);
  }, []);
  const showSaved = useCallback((key: string) => {
    clearTimeout(timer.current);
    setSaved(key);
    timer.current = setTimeout(() => setSaved(undefined), SAVED_FOR_MS);
  }, []);
  const [windows, setWindows] = useState(0);
  const showIn = useCallback(() => {
    setWindows((count) => count + 1);
    return () => setWindows((count) => count - 1);
  }, []);
  const forms = useMemo(() => ({ leave, add, saved, showSaved }), [saved]);

  const go = async (save: boolean) => {
    if (!leaving || busy) return;
    setBusy(true);
    try {
      // The ones that can't be saved stay open and show what is wrong.
      if (save && !(await Promise.all(leaving.forms.map((form) => form.save()))).every(Boolean)) return;
      for (const form of leaving.forms) {
        form.release();
        if (!leaving.closing) form.close(save);
      }
      leaving.go();
    } finally {
      setBusy(false);
      setLeaving(undefined);
    }
  };

  const onlyDiscard = leaving?.forms.some((form) => form.onlyDiscard) ?? false;
  const question = onlyDiscard ? (
    <Dialog open title="Discard what you typed?" text="It isn’t saved yet." onClose={() => setLeaving(undefined)}>
      <Button label="Keep editing" look="main" wide={phone} onPress={() => setLeaving(undefined)} />
      <Button label="Discard" wide={phone} onPress={() => void go(false)} />
    </Dialog>
  ) : (
    <Dialog open={leaving !== undefined} title="Save your changes?" text="You changed something here, and it isn’t saved yet." onClose={() => setLeaving(undefined)}>
      <Button label="Save" look="main" wide={phone} disabled={busy} onPress={() => void go(true)} />
      <Button label="Discard changes" wide={phone} disabled={busy} onPress={() => void go(false)} />
      <View>
        <Button label="Keep editing" look="text" wide={phone} disabled={busy} onPress={() => setLeaving(undefined)} />
      </View>
    </Dialog>
  );
  return (
    <Context.Provider value={forms}>
      <Question.Provider value={{ question, showIn }}>
        {children}
        {windows === 0 && question}
      </Question.Provider>
    </Context.Provider>
  );
}
