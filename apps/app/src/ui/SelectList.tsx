import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';

import type { Option } from './choice';
import { space } from './tokens';

/**
 * Whether a dropdown opens `SelectList`. It is only for browsers on a computer that can't draw their own
 * list in the page, which today are Firefox and Safari. Phones have a better one, and Chrome and Edge get
 * theirs from `theme.tsx`.
 */
export const needsList = () => !CSS.supports('appearance', 'base-select') && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Whether this key opens a dropdown. The rest changes it while it is closed, which the browser does. */
export function opensList({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) {
  if (ctrlKey || metaKey) return false;
  const arrow = key === 'ArrowDown' || key === 'ArrowUp';
  return key === ' ' || key === 'F4' || (arrow && (altKey || /Mac/.test(navigator.platform)));
}

interface SelectListProps<T extends string> {
  label: string;
  labelledBy: string | undefined;
  field: RefObject<HTMLSelectElement | null>;
  value: T;
  options: readonly Option<T>[];
  scale: number;
  font: CSSProperties;
  onChoose(value: T): void;
  /** `back` is whether the field gets the focus again. */
  onClose(back: boolean): void;
}

/** The options move this many at once with Page Up and Page Down. */
const PAGE = 8;
/** Letters typed within this time are one word. */
const WORD_MS = 700;

/** The open list of a dropdown. It looks like the one in Chrome, whose styles are in `theme.tsx` too. */
export function SelectList<T extends string>({ label, labelledBy, field, value, options, scale, font, onChoose, onClose }: SelectListProps<T>) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((option) => option.value === value)));
  /** The ring is only for the keyboard. Next to the mouse it would be too much. */
  const [keyboard, setKeyboard] = useState(false);
  const typed = useRef({ text: '', at: 0 });
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const [box, at] = [list.current!, field.current!.getBoundingClientRect()];
    // Over everything, also over a dialog, and nothing cuts it off.
    box.showPopover();
    const gap = space[4] * scale;
    const [over, under] = [at.top - 2 * gap, window.innerHeight - at.bottom - 2 * gap];
    const down = under >= Math.min(box.offsetHeight, over);
    const height = Math.min(box.offsetHeight, down ? under : over);
    Object.assign(box.style, { left: `${at.left}px`, width: `${at.width}px`, maxHeight: `${height}px`, top: `${down ? at.bottom + gap : at.top - gap - height}px` });
    const chosen = box.children[active] as HTMLElement | undefined;
    if (chosen) box.scrollTop = chosen.offsetTop - (box.clientHeight - chosen.offsetHeight) / 2;
    box.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    // The field moves away from the list.
    const scrolled = (event: Event) => event.target !== list.current && close.current(true);
    const resized = () => close.current(true);
    window.addEventListener('scroll', scrolled, true);
    window.addEventListener('resize', resized);
    return () => {
      window.removeEventListener('scroll', scrolled, true);
      window.removeEventListener('resize', resized);
    };
  }, []);

  const go = (to: number) => {
    const next = Math.min(options.length - 1, Math.max(0, to));
    setActive(next);
    setKeyboard(true);
    list.current!.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  const choose = (at: number) => {
    const option = options[at];
    if (option && option.value !== value) onChoose(option.value);
    onClose(true);
  };
  const find = (letter: string) => {
    const now = performance.now();
    const { text, at } = typed.current;
    const word = (now - at < WORD_MS ? text : '') + letter.toLowerCase();
    typed.current = { text: word, at: now };
    // The same letter again goes to the next one that starts with it.
    const start = word.length === 1 ? active + 1 : active;
    const order = options.map((_, i) => (start + i) % options.length);
    const found = order.find((i) => options[i]!.label.toLowerCase().startsWith(word));
    if (found !== undefined) go(found);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    if (event.ctrlKey || event.metaKey) return;
    const moves: Record<string, number> = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + PAGE, PageUp: active - PAGE, Home: 0, End: options.length - 1 };
    if (key === 'Tab') return onClose(true); // Then the browser goes on from the field.
    // Nothing else hears it, such as Escape in a dialog.
    event.stopPropagation();
    event.preventDefault();
    if (key === 'Escape' || key === 'F4' || (event.altKey && key in moves)) onClose(true);
    else if (key in moves) go(moves[key]!);
    else if (key === 'Enter' || (key === ' ' && performance.now() - typed.current.at > WORD_MS)) choose(active);
    else if (key.length === 1) find(key);
  };

  return (
    <div
      ref={list}
      popover="manual"
      className="love-list"
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-activedescendant={`${id}-${active}`}
      style={font}
      onKeyDown={onKeyDown}
      onBlur={() => onClose(false)}
    >
      {options.map((option, i) => (
        <div
          key={option.value}
          id={`${id}-${i}`}
          role="option"
          aria-selected={option.value === value}
          data-active={i === active ? (keyboard ? 'keyboard' : 'mouse') : undefined}
          onMouseMove={() => {
            setActive(i);
            setKeyboard(false);
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(i)}
        >
          {option.label}
        </div>
      ))}
    </div>
  );
}
