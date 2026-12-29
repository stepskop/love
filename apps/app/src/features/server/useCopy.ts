import { useEffect, useRef, useState } from 'react';

const SAID_FOR_MS = 2_000;

/** A button that copies, and says for a moment whether it did. Only for the browser. */
export function useCopy(label: string) {
  const [said, setSaid] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    label: said ?? label,
    copy: (text: string) =>
      void copyText(text).then((copied) => {
        clearTimeout(timer.current);
        setSaid(copied ? 'Copied' : 'Select it and copy it yourself');
        timer.current = setTimeout(() => setSaid(undefined), SAID_FOR_MS);
      }),
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Browsers have it only with https, and a home server often has none. This older way works there.
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    // An open window takes the focus back from everything outside of it.
    const windows = document.querySelectorAll('[role=dialog]');
    const before = document.activeElement as HTMLElement | null;
    (windows[windows.length - 1] ?? document.body).append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    before?.focus();
    return copied;
  }
}
