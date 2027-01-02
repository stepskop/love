import { useIsFocused, useNavigation, usePathname, useRoutePath, useSegments } from 'expo-router';
import { useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeStatus } from '../../data/describe';
import { useStatus } from '../../data/StoreProvider';
import { appearOnWeb, byGesture, Icon, makeStyles, MOVE_MS, Press, radius, scrollBarWidth, size, space, Text, textTokens, useMoved, useTheme } from '../../ui';
import { BackLink } from './BackLink';
import { useNavigationContext } from './NavigationProvider';
import { PLACES } from './places';
import { CORNER } from './SettingsCorner';
import { useSlidingStyles } from './sliding';
import { TitleBar } from './TitleBar';
import { LineOverScrollBar, SHRINKS_AT, TOP_NAV, TopNav } from './TopNav';

interface TitleProps {
  title: string;
  /** Under the title, in a sentence or two. */
  intro?: string;
  /** Right of the title on a wide screen. */
  beside?: ReactNode;
}

interface PageProps extends Omit<TitleProps, 'title'> {
  /** Missing when what is in the page starts with its own `PageTitle`, because only that knows it. */
  title?: string;
  /** To the page it opened from: over the title on a wide screen, and an arrow beside it on phones. The label is the name of that page. */
  back?: { label: string; onPress(): void };
  /** Makes the page at least as high as the screen, for something in the middle of it. */
  tall?: boolean;
  children: ReactNode;
}

/** How much of the screen a list comes back from, because it was under the form. */
const BEHIND = 0.3;

/**
 * Keeps the room of the scroll bar on short pages too, so the page doesn't move sideways when it gets longer.
 * Safari ignores `scrollbarGutter` for the bars that `theme.tsx` styles. Those are unseen on a short page, so
 * they can always be there. Firefox could show an empty one.
 */
const ROOM_FOR_BAR =
  Platform.OS === 'web' &&
  typeof CSS !== 'undefined' &&
  (CSS.supports('selector(::-webkit-scrollbar)') ? ({ overflowY: 'scroll' } as ViewStyle) : ({ scrollbarGutter: 'stable' } as ViewStyle));

/** The frame of every screen: its title, the space around it, and a warning when nothing can be saved. */
export function Page({ title, intro, back, beside, tall = false, children }: PageProps) {
  const styles = useStyles();
  const { wide, scale } = useTheme();
  const focused = useIsFocused();
  const behind = useBehindForm(focused);
  const { top } = useSafeAreaInsets();
  const status = useStatus();
  const page = useAppearing(focused);
  const slides = useSlidingStyles();
  const path = useRoutePath();
  // It slides in over the page it opens from, and covers it. Browsers show only one of them.
  const over = Platform.OS !== 'web' && !PLACES.some(({ href }) => href === path);
  const { scroller, onScroll, slim, over: overPage } = useScrolled(focused || behind);
  return (
    <KeyboardAvoidingView style={[styles.fill, over && styles.covers]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {!wide && <TitleBar named />}
      <View ref={wide ? undefined : page} style={styles.fill}>
        {!wide && title !== undefined && (
          <Animated.View ref={slides.views.title} style={[styles.head, overPage && styles.scrolled, { paddingTop: top + space[12] * scale, paddingRight: scrollBarWidth() }, slides.title]}>
            <View style={styles.headInside}>
              {back && (
                <Press hover="shade" role="button" aria-label={`Back to ${back.label}`} onPress={back.onPress} style={styles.back}>
                  <Icon name="back" />
                </Press>
              )}
              <ShrinkingTitle small={overPage}>{title}</ShrinkingTitle>
            </View>
          </Animated.View>
        )}
        <ScrollView
          ref={scroller}
          testID={wide ? 'under-nav' : undefined}
          style={[styles.fill, ROOM_FOR_BAR, wide && styles.underNav]}
          contentContainerStyle={tall && styles.tall}
          keyboardShouldPersistTaps="handled"
          onScroll={wide && Platform.OS !== 'web' ? undefined : onScroll}
          scrollEventThrottle={16}
        >
          {/* The screens under this one are still there, and would have it too. */}
          {wide && (focused || behind) && <TopNav slim={slim} over={overPage} />}
          <View ref={wide ? page : undefined} style={[styles.page, tall && styles.tall]}>
            {wide && title !== undefined && (
              <View style={styles.parts}>
                {back && <BackLink {...back} />}
                <PageTitle title={title} intro={intro} beside={beside} />
              </View>
            )}
            <Animated.View ref={slides.views.content} testID="under-title" style={[styles.parts, tall && styles.tall, slides.content]}>
              {!wide && intro !== undefined && <Text color="inkMuted">{intro}</Text>}
              {status?.kind === 'offline' && (
                <Text role="alert" color="loss">
                  {describeStatus(status)}
                </Text>
              )}
              {children}
            </Animated.View>
          </View>
        </ScrollView>
        {wide && <LineOverScrollBar slim={slim} over={overPage} />}
      </View>
    </KeyboardAvoidingView>
  );
}

/** The title of a page on a wide screen. */
export function PageTitle({ title, intro, beside }: TitleProps) {
  const styles = useStyles();
  return (
    <View style={styles.top}>
      <View style={styles.title}>
        <Text type="title">{title}</Text>
        {intro !== undefined && <Text color="inkMuted">{intro}</Text>}
      </View>
      {beside}
    </View>
  );
}

/** What the scrolled page means for the navigation over it. It stays slim until the page is nearly at its top, so it doesn't change back and forth. */
function useScrolled(shown: boolean) {
  const { scale, wide } = useTheme();
  const calm = useReducedMotion();
  const { top } = useNavigationContext();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [now, setNow] = useState({ slim: false, over: false });
  const onScroll = (event?: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollTop = Platform.OS === 'web' ? (scroller.current!.getScrollableNode() as unknown as HTMLElement).scrollTop : event!.nativeEvent.contentOffset.y;
    const over = scrollTop > space[8] * scale;
    setNow((last) => {
      const slim = scrollTop >= SHRINKS_AT * scale || (last.slim && over);
      return last.slim === slim && last.over === over ? last : { slim, over };
    });
  };
  useLayoutEffect(() => {
    if (!shown) return;
    // On a wide screen, a page that is opened from the navigation starts at its top. With the browser's back button it is as it was left.
    if (wide && top.current.next) scroller.current?.scrollTo({ y: 0, animated: false });
    top.current.next = false;
    top.current.go = (stays) => {
      if (stays) scroller.current?.scrollTo({ y: 0, animated: !calm });
      else top.current.next = true;
    };
    if (Platform.OS === 'web') onScroll();
  }, [shown]);
  return { ...now, scroller, onScroll };
}

/** The title of a page on phones. It stays over the page, and gets smaller once that is scrolled. Its room stays the same, so nothing under it moves. */
function ShrinkingTitle({ small, children }: { small: boolean; children: string }) {
  const styles = useStyles();
  const size = useMoved(small ? textTokens.heading.fontSize / textTokens.amount.fontSize : 1);
  const smaller = useAnimatedStyle(() => ({ transform: [{ scale: size.value }] }));
  return (
    <Animated.View style={[styles.shrinking, smaller]}>
      <Text type="title">{children}</Text>
    </Animated.View>
  );
}

/** Whether only a form is over this page, so it can still be seen. */
function useBehindForm(focused: boolean) {
  const navigation = useNavigation();
  const [, screen] = useSegments() as string[];
  return !focused && screen === '[item]' && navigation.getParent()?.isFocused() === true;
}

/**
 * On the phone, what opens from a list slides in from the right, and the list comes back from the left.
 * The apps do that by themselves, browsers don't. Other places slide with `useSliding`.
 */
function useAppearing(focused: boolean) {
  const { wide } = useTheme();
  const { width } = useWindowDimensions();
  const view = useRef<ComponentRef<typeof View>>(null);
  const calm = useReducedMotion();
  const path = usePathname();
  const { onWeb, lastPath } = useNavigationContext().page;
  useLayoutEffect(() => {
    if (!focused) return;
    const before = lastPath.current;
    lastPath.current = path;
    if (calm || wide || Platform.OS !== 'web') return;
    const from = before === undefined || before === path ? undefined : comesFrom(before, path, width);
    const now = performance.now();
    if (from) onWeb.current = { x: from, at: now };
    // A page that gets its data goes on where the page that waited for it was.
    const passed = onWeb.current && now - onWeb.current.at;
    if (passed !== undefined && passed < MOVE_MS) appearOnWeb(view.current, onWeb.current!.x, passed);
  }, [focused, path]);
  return view;
}

function comesFrom(before: string, path: string, width: number) {
  // Phones have their own animation for the back gesture in the browser. Two would play.
  if (byGesture()) return;
  if (path.startsWith(`${before}/`)) return width;
  if (before.startsWith(`${path}/`)) return -width * BEHIND;
}

const useStyles = makeStyles(({ colors, wide, scale }) => ({
  fill: { flex: 1 },
  covers: { backgroundColor: colors.page },
  parts: { gap: wide ? space[20] : space[16] },
  tall: { flexGrow: 1 },
  // The browser doesn't scroll a field or a button under the navigation. React Native doesn't know this style.
  underNav: { scrollPaddingTop: (TOP_NAV + space[20]) * scale } as ViewStyle,
  page: {
    width: '100%',
    maxWidth: wide ? size.page + 2 * space[20] : size.phone / scale,
    alignSelf: 'center',
    paddingHorizontal: wide ? space[20] : space[16],
    paddingTop: wide ? TOP_NAV + space[20] + space[4] : space[4],
    paddingBottom: wide ? space[56] : space[28],
    gap: wide ? space[20] : space[16],
  },
  // As high as the button in the corner, which is beside it.
  head: { borderBottomWidth: 1, borderBottomColor: 'transparent', paddingBottom: space[12] },
  scrolled: { borderBottomColor: colors.line },
  headInside: { flexDirection: 'row', alignItems: 'center', gap: space[4], width: '100%', maxWidth: size.phone / scale, minHeight: size.touch, alignSelf: 'center', paddingLeft: space[16], paddingRight: space[16] + CORNER },
  back: { alignSelf: 'flex-start', width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', marginLeft: -space[12], borderRadius: radius.pill },
  shrinking: { flexShrink: 1, transformOrigin: 'left center' },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[20] },
  title: { flexShrink: 1, maxWidth: 760, gap: space[8] },
}));
