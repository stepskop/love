import { planYear } from '@love/core';
import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode, type RefObject } from 'react';

import { connectedTo, useApps } from '../../data/AppsProvider';
import { useData } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { useTheme, type Whereabouts } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { useHold } from '../opening/Opening';
import { readPlan, withRate } from '../plan/plan';
import { NO_NUMBERS, numbersOf, type Numbers } from './numbers';
import type { Jump } from './places';

/** Where a page comes from in a browser, and when it started. */
interface Appearing {
  x: number;
  at: number;
}

interface Navigation {
  /** Asks first when something on this screen isn't saved. */
  jump: Jump;
  /** Set by `Screens`, because only they know their screens. */
  connect(jump: Jump): void;
  numbers: Numbers;
  /** Where the color of the current place is, on wide screens in `TopNav` and on phones in `TabBar` and `SettingsCorner`. */
  color: Whereabouts;
  /** How `TopNav` looks and since when, because each page has its own. And how wide it and the texts in it are. */
  topNav: RefObject<{ slim: boolean; at: number; widths: Map<string, number> }>;
  /** Whether the page that opens next starts at its top, and how the current one gets there. */
  top: RefObject<{ next: boolean; go?: (stays: boolean) => void }>;
  /** How the current page appears. Shared, because a page that gets its data is another one than the page that waited for it. */
  page: { onWeb: RefObject<Appearing | undefined>; lastPath: RefObject<string | undefined> };
}

const Context = createContext<Navigation | undefined>(undefined);

export function useNavigationContext(): Navigation {
  const navigation = useContext(Context);
  if (!navigation) throw new Error('Put a NavigationProvider around the screens');
  return navigation;
}

/** What the navigation of wide screens and of phones have in common. Calculated once, not on every screen. */
export function NavigationProvider({ children }: { children: ReactNode }) {
  const { leave } = useFormsContext();
  const { data, error: unread } = useData(readPlan);
  const day = today();
  const { now, error } = useApps();
  const portfolio = connectedTo('trading212', now)?.data;
  // Without the exchange rate, free money would jump a moment later.
  const known = data && (!data.autoInvest || now || error !== undefined) ? data : undefined;
  useHold(!known && unread === undefined);
  const numbers = useMemo<Numbers>(
    () => (known ? numbersOf(withRate(known, portfolio), planYear(day), day, portfolio) : NO_NUMBERS),
    [known, day, portfolio],
  );
  const { wide } = useTheme();
  // The tiles and the tabs are in other places.
  const color = useMemo<Whereabouts>(() => ({ places: new Map() }), [wide]);
  const [onWeb, lastPath] = [useRef<Appearing>(undefined), useRef<string>(undefined)];
  const page = useMemo(() => ({ onWeb, lastPath }), []);
  const topNav = useRef({ slim: false, at: -Infinity, widths: new Map<string, number>() });
  const top = useRef<Navigation['top']['current']>({ next: false });
  const go = useRef<Jump>(undefined);
  const connect = useCallback((jump: Jump) => void (go.current = jump), []);
  const jump = useCallback<Jump>(
    (screen) =>
      leave(() => {
        top.current.next = true;
        go.current?.(screen);
      }),
    [leave],
  );
  const value = useMemo(() => ({ jump, connect, numbers, color, topNav, top, page }), [color, jump, connect, numbers]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
