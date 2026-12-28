import { planYear } from '@love/core';
import { Link, router, usePathname, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { today } from '../../data/today';
import { Icon, makeStyles, radius, size, space, Text, type IconName } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';

interface Destination {
  name: string;
  href: Href & string;
}

const TOP: Destination[] = [
  { name: 'Overview', href: '/' },
  { name: 'Income', href: '/income' },
  { name: 'Invoices', href: '/invoices' },
  { name: 'Taxes', href: '/taxes' },
  { name: 'Spending', href: '/spending' },
  { name: 'Investments', href: '/investments' },
];
const BOTTOM: (Destination & { icon: IconName; also?: string[] })[] = [
  { name: 'Overview', href: '/', icon: 'overview' },
  { name: 'Income', href: '/income', icon: 'income' },
  { name: 'Spending', href: '/spending', icon: 'spending' },
  { name: 'Investments', href: '/investments', icon: 'investments' },
  { name: 'More', href: '/more', icon: 'more', also: ['/invoices', '/taxes', '/settings'] },
];

const isAt = (path: string, href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

/** Opens another screen as it was left, with what was typed there. The address alone would start it again. */
type Jump = (screen: string) => void;

function pressed(href: Href & string, path: string, jump: Jump): ComponentProps<typeof Link>['onPress'] {
  return (event) => {
    if ('metaKey' in event && (event.metaKey || event.ctrlKey || event.shiftKey)) return; // A new tab or window.
    event.preventDefault(); // The link itself would load the whole page again.
    if (path === href) return;
    if (isAt(path, href)) router.dismissTo(href); // From a form back to its list.
    else jump(href === '/' ? 'index' : href.slice(1));
  };
}

/** Asks first when something on this screen isn't saved. */
function useAsking(jump: Jump): Jump {
  const { leave } = useFormsContext();
  return (screen) => leave(() => jump(screen));
}

/** Navigation on wide screens. */
export function TopNav(props: { jump: Jump }) {
  const styles = useStyles();
  const jump = useAsking(props.jump);
  const path = usePathname();
  const link = ({ name, href }: Destination) => {
    const here = isAt(path, href);
    return (
      <Link key={href} href={href} onPress={pressed(href, path, jump)} asChild>
        <Pressable role="link" aria-current={here ? 'page' : undefined} style={here ? styles.here : styles.link}>
          <Text type="bodyStrong" color={here ? 'onInk' : 'inkSoft'}>
            {name}
          </Text>
        </Pressable>
      </Link>
    );
  };
  return (
    <View role="navigation" style={styles.top}>
      <View style={styles.inside}>
        <Text type="heading">Love</Text>
        <View style={styles.links}>{TOP.map(link)}</View>
        <Text color="inkSoft">{planYear(today())} plan</Text>
        {link({ name: 'Settings', href: '/settings' })}
      </View>
    </View>
  );
}

/** Navigation on phones. */
export function TabBar(props: { jump: Jump }) {
  const styles = useStyles();
  const jump = useAsking(props.jump);
  const path = usePathname();
  const { bottom } = useSafeAreaInsets();
  return (
    <View role="navigation" style={[styles.bottom, { paddingBottom: Math.max(bottom, space[8]) }]}>
      {BOTTOM.map(({ name, href, icon, also = [] }) => {
        const here = [href, ...also].some((one) => isAt(path, one));
        const color = here ? 'accentText' : 'inkSoft';
        return (
          <Link key={href} href={href} onPress={pressed(href, path, jump)} asChild>
            <Pressable role="link" aria-current={here ? 'page' : undefined} style={styles.tab}>
              <Icon name={icon} color={color} />
              <Text type="caption" color={color} numberOfLines={1}>
                {name}
              </Text>
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}

// Link can't pass on a list of styles to what is inside it, so `here` repeats `link`.
const link = { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: space[16], borderRadius: radius.pill } as const;

const useStyles = makeStyles(({ colors }) => ({
  // As wide as the page under it.
  inside: { flexDirection: 'row', alignItems: 'center', gap: space[20], width: '100%', maxWidth: size.page + 2 * space[20], alignSelf: 'center', paddingHorizontal: space[20] },
  top: {
    paddingVertical: space[12],
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4], flex: 1 },
  link,
  here: { ...link, backgroundColor: colors.ink },
  bottom: { flexDirection: 'row', paddingTop: space[4], paddingHorizontal: space[4], backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: space[4] },
}));
