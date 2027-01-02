import { useState } from 'react';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What is typed in a form. It starts as what is saved, and follows it when that changes later, such as
 * from another device, unless the person is in the middle of their own changes. `differs` is for a
 * draft in which not everything is a change.
 */
export function useDraft<T extends object>(saved: T, differs: (draft: T, first: T) => boolean = (draft, first) => !same(draft, first)) {
  const [seen, setSeen] = useState(saved);
  const [first, setFirst] = useState(saved);
  const [draft, setDraft] = useState(saved);
  const unsaved = differs(draft, first);
  if (!same(saved, seen)) {
    setSeen(saved);
    if (!unsaved) {
      setFirst(saved);
      setDraft(saved);
    }
  }
  return {
    draft,
    unsaved,
    change: (part: Partial<T>) => setDraft({ ...draft, ...part }),
    /** Call it once the draft is saved. */
    settle: () => setFirst(draft),
    /** Throws the changes away. */
    reset: () => {
      setFirst(saved);
      setDraft(saved);
    },
  };
}
