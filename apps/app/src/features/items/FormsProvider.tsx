import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button, Dialog, useTheme } from '../../ui';

/** A form with unsaved changes. */
export interface UnsavedForm {
  /** Whether it is on the screen that is shown. The other tabs keep their forms. */
  here(): boolean;
  /** Returns whether it was saved. If not, the form says why. */
  save(): Promise<boolean>;
  /** Nothing holds the screen any more. */
  release(): void;
  close(saved: boolean): void;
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

export function useFormsContext(): Forms {
  const forms = useContext(Context);
  if (!forms) throw new Error('This is outside of FormsProvider.');
  return forms;
}

const SAVED_FOR_MS = 4_000;

/** Knows what isn't saved yet, asks about it before it would be lost, and remembers what was just saved. */
export function FormsProvider({ children }: { children: ReactNode }) {
  const { wide } = useTheme();
  const unsaved = useRef(new Set<UnsavedForm>());
  const [leaving, setLeaving] = useState<{ go: () => void; closing: boolean; forms: UnsavedForm[] }>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const leave = useCallback((go: () => void, closing = false, only?: UnsavedForm) => {
    const forms = only ? [only] : [...unsaved.current].filter((form) => form.here());
    if (forms.length > 0) setLeaving({ go, closing, forms });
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

  return (
    <Context.Provider value={forms}>
      {children}
      <Dialog open={leaving !== undefined} title="Save your changes?" text="You changed something here, and it isn’t saved yet." onClose={() => setLeaving(undefined)}>
        <Button label="Save" look="main" wide={!wide} disabled={busy} onPress={() => void go(true)} />
        <Button label="Discard changes" wide={!wide} disabled={busy} onPress={() => void go(false)} />
        <View>
          <Button label="Keep editing" look="text" wide={!wide} disabled={busy} onPress={() => setLeaving(undefined)} />
        </View>
      </Dialog>
    </Context.Provider>
  );
}
