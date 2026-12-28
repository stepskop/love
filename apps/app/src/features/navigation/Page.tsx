import { useIsFocused, usePathname } from 'expo-router';
import { useLayoutEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeStatus } from '../../data/describe';
import { useStatus } from '../../data/StoreProvider';
import { appearOnWeb, fade, makeStyles, move, MOVE_MS, size, space, Text, useTheme } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { TopNav } from './TopNav';

interface PageProps {
  /** The Overview has none on a wide screen: its main number is the title. */
  title?: string;
  /** Over the title, such as a link back. */
  above?: ReactNode;
  /** Under the title, in a sentence or two. */
  intro?: string;
  /** Right of the title on a wide screen. */
  beside?: ReactNode;
  children: ReactNode;
}

/** How far a page rises when it opens. */
const RISE = space[14];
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
export function Page({ title, intro, above, beside, children }: PageProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const focused = useIsFocused();
  const { top } = useSafeAreaInsets();
  const status = useStatus();
  const appearing = useAppearing(focused);
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={[styles.fill, ROOM_FOR_BAR]} contentContainerStyle={[styles.page, !wide && { paddingTop: top + space[16] }]} keyboardShouldPersistTaps="handled">
        {/* The screens under this one are still there, and would have it too. */}
        {wide && focused && <TopNav />}
        <Animated.View {...appearing}>
          {above}
          {title !== undefined && (
            <View style={styles.top}>
              <View style={styles.title}>
                <Text type="title">{title}</Text>
                {intro !== undefined && <Text color="inkMuted">{intro}</Text>}
              </View>
              {beside}
            </View>
          )}
          {status?.kind === 'offline' && (
            <Text role="alert" color="loss">
              {describeStatus(status)}
            </Text>
          )}
          {children}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/**
 * Another place fades in and rises. On the phone, what opens from a list slides in from the right, and
 * the list comes back from the left. The apps do that by themselves, browsers don't.
 */
function useAppearing(focused: boolean) {
  const { wide, scale } = useTheme();
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const view = useRef<ComponentRef<typeof View>>(null);
  const calm = useReducedMotion();
  const path = usePathname();
  const { y, seen, onWeb, lastPath } = useNavigationContext().page;
  useLayoutEffect(() => {
    if (!focused) return;
    const before = lastPath.current;
    lastPath.current = path;
    if (calm) return;
    const from = before === undefined || before === path ? undefined : comesFrom(before, path, wide ? 0 : width);
    if (Platform.OS === 'web') {
      const now = performance.now();
      if (from) onWeb.current = { x: from.x, y: from.y * scale, at: now };
      // A page that gets its data goes on where the page that waited for it was.
      const passed = onWeb.current && now - onWeb.current.at;
      if (passed !== undefined && passed < MOVE_MS) appearOnWeb(view.current, onWeb.current!, passed);
    } else if (from && from.y > 0) {
      seen.value = 0;
      seen.value = fade(1);
      y.value = from.y * scale;
      y.value = move(0);
    }
  }, [focused, path]);
  const now = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: y.value }] }));
  return { ref: view, style: [styles.content, now] };
}

/** `width` is how far it slides, or 0. */
function comesFrom(before: string, path: string, width: number) {
  if (before.split('/')[1] !== path.split('/')[1]) return { x: 0, y: RISE };
  // Phones have their own animation for the back gesture in the browser. Two would play.
  if (width === 0 || byGesture()) return;
  if (path.startsWith(`${before}/`)) return { x: width, y: 0 };
  if (before.startsWith(`${path}/`)) return { x: -width * BEHIND, y: 0 };
}

let browserMoved = -Infinity;
if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('popstate', () => (browserMoved = performance.now()), true);
/** Whether the browser itself went back or forward just now. A button in the app changes the page first, and the browser follows. */
const byGesture = () => Platform.OS === 'web' && performance.now() - browserMoved < 100;

const useStyles = makeStyles(({ colors, wide, scale }) => ({
  fill: { flex: 1, backgroundColor: colors.page },
  page: {
    width: '100%',
    maxWidth: wide ? size.page + 2 * space[20] : size.phone / scale,
    alignSelf: 'center',
    paddingHorizontal: wide ? space[20] : space[16],
    paddingTop: space[16],
    paddingBottom: wide ? space[56] : space[28],
    gap: wide ? space[20] : space[16],
  },
  content: { gap: wide ? space[20] : space[16] },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[20] },
  title: { flexShrink: 1, maxWidth: 760, gap: space[8] },
}));
