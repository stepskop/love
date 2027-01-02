import { router, type Href, type LinkProps } from 'expo-router';

import type { IconName } from '../../ui';

export interface Place {
  name: string;
  href: Href & string;
  icon: IconName;
}

export const OVERVIEW: Place = { name: 'Overview', href: '/', icon: 'overview' };
export const INCOME: Place = { name: 'Incomes', href: '/income', icon: 'income' };
export const TAXES: Place = { name: 'Taxes', href: '/taxes', icon: 'taxes' };
export const SPENDING: Place = { name: 'Expenses', href: '/expenses', icon: 'spending' };
export const INVESTMENTS: Place = { name: 'Investments', href: '/investments', icon: 'investments' };
/** Only for the admin of the server, in a browser. */
export const SERVER: Place = { name: 'Server', href: '/server', icon: 'server' };
export const SETTINGS: Place = { name: 'Settings', href: '/settings', icon: 'settings' };

export const PLACES = [OVERVIEW, INCOME, TAXES, SPENDING, INVESTMENTS, SETTINGS, SERVER];

/** In the bar of phones, and next to each other when a finger slides between them. */
export const TABS = [OVERVIEW, INCOME, SPENDING, INVESTMENTS, TAXES];
const ALL = [...TABS, ...PLACES.filter((place) => !TABS.includes(place))].map(({ href }) => href);
/** The address of a screen of the tabs. */
export const hrefOf = (screen: string) => (screen === 'index' ? '/' : `/${screen}`);
export const screenOf = ({ href }: Place) => (href === '/' ? 'index' : href.slice(1));
/** From left to right on phones. Settings is after the bar, and Server, which opens from it, after that. */
export const orderOf = (screen: string) => ALL.indexOf(hrefOf(screen)) + 1 || ALL.length + 1;

export const isAt = (path: string, { href }: Place) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

/** Opens another screen as it was left, with what was typed there. The address alone would start it again. */
export type Jump = (screen: string) => void;

/** `toTop` is for a navigation that always shows a page from its top. */
export function pressed(place: Place, path: string, jump: Jump, toTop?: (stays: boolean) => void): LinkProps['onPress'] {
  const { href } = place;
  return (event) => {
    if ('metaKey' in event && (event.metaKey || event.ctrlKey || event.shiftKey)) return; // A new tab or window.
    event.preventDefault(); // The link itself would load the whole page again.
    if (isAt(path, place)) toTop?.(path === href);
    if (path === href) return;
    if (isAt(path, place)) router.dismissTo(href); // From a form back to its list.
    else jump(screenOf(place));
  };
}
