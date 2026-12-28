import { planYear } from '@love/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useData } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { useFormsContext } from '../items/FormsProvider';
import { readPlan } from '../plan/plan';
import { NO_NUMBERS, numbersOf, type Numbers } from './numbers';
import type { Jump } from './places';

interface Navigation {
  /** Asks first when something on this screen isn't saved. Closes the menu. */
  jump: Jump;
  /** Set by the tabs, because only they know their screens. */
  connect(jump: Jump): void;
  numbers: Numbers;
  /** The menu of the phone. */
  menuOpen: boolean;
  setMenuOpen(open: boolean): void;
  /** How high the bar under the menu is. */
  barHeight: number;
  setBarHeight(height: number): void;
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
  const { data } = useData(readPlan);
  const day = today();
  const numbers = useMemo(() => (data ? numbersOf(data, planYear(day), day) : NO_NUMBERS), [data, day]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const go = useRef<Jump>(undefined);
  const connect = useCallback((jump: Jump) => void (go.current = jump), []);
  const jump = useCallback<Jump>(
    (screen) => {
      setMenuOpen(false);
      leave(() => go.current?.(screen));
    },
    [leave],
  );
  const value = useMemo(() => ({ jump, connect, numbers, menuOpen, setMenuOpen, barHeight, setBarHeight }), [jump, connect, numbers, menuOpen, barHeight]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Inside the tabs. Draws nothing. */
export function Connect({ jump }: { jump: Jump }) {
  const { connect } = useNavigationContext();
  useEffect(() => connect(jump));
  return null;
}
