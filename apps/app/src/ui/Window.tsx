import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ColorName } from './colors';
import { Icon, type IconName } from './Icon';
import { byGesture, goAwayOnWeb, movedByBrowser } from './motion';
import { Press, PressText } from './Press';
import { useSheet } from './sheet';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

export interface WindowProps {
  title: string;
  /** The name of the page behind it. The way back on the phone. */
  back: string;
  /** On the phone, only as high as its content. For one or two fields. */
  small?: boolean;
  /** The cross, the way back, Escape, pressing outside and pulling it down. It may stay open, for a question. */
  onClose(): void;
  onRemove?(): void;
  /** "Remove Base pay" */
  removeLabel?: string;
  /** While it saves or removes. */
  busy?: boolean;
  /** Stays under the content, such as Save. */
  footer?: ReactNode;
  /** Each time it changes, the first mistake is brought into view. */
  mistakes?: number;
  children: ReactNode;
}

const ON_WEB = Platform.OS === 'web';
/** How far a window rises when it opens. */
const RISE = 16;
/** How long a pull-up that was pulled down has to close, before it comes back up. */
const CLOSES_IN_MS = 100;

/** Over the page, never inside a list: a window on a wide screen, a pull-up on the phone. The page behind stays where it was. */
export function Window({ title, back, small = false, onClose, onRemove, removeLabel = 'Remove', busy = false, footer, mistakes = 0, children }: WindowProps) {
  const styles = useStyles();
  const { wide, scale } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const calm = useReducedMotion();
  const room = useRoom();
  const [scrolled, setScrolled] = useState(false);
  const comeBack = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { down, sheetView, veilView, panHandlers, onLayout, back: settle } = useSheet(true, () => {
    onClose();
    comeBack.current = setTimeout(settle, CLOSES_IN_MS);
  });
  useEffect(() => () => clearTimeout(comeBack.current), []);

  const rise = RISE * scale;
  const sheet = useAnimatedStyle(() => (wide ? { opacity: 1 - down.value, transform: [{ translateY: down.value * rise }] } : { opacity: 1, transform: [{ translateY: `${down.value * 100}%` }] }), [wide, rise]);
  const veil = useAnimatedStyle(() => ({ opacity: 1 - down.value }));

  // It is gone from the app at once, so nothing waits for it. In a browser, a copy of it leaves the screen.
  const all = useRef<ComponentRef<typeof View>>(null);
  const leaving = useRef(() => {});
  leaving.current = () => {
    if (calm || (!wide && byGesture())) return;
    goAwayOnWeb(all.current, { sheet: sheetView.current, veil: veilView.current }, wide ? { opacity: 0, transform: `translateY(${rise}px)` } : { transform: 'translateY(100%)' });
  };
  useLayoutEffect(() => () => leaving.current(), []);

  const byKey = useEscape(onClose);
  useFocusBack();

  const fields = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (mistakes === 0) return;
    if (!ON_WEB) return fields.current?.scrollTo({ y: 0 });
    const first = (sheetView.current as unknown as HTMLElement | null)?.querySelector('[aria-invalid=true],[role=alert]');
    first?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  }, [mistakes]);

  const close = <IconButton name="close" label="Close" color="ink" hovered="inkSoft" onPress={onClose} />;
  const remove = onRemove && <IconButton name="trash" label={removeLabel} color="loss" hovered="onLossTint" disabled={busy} onPress={onRemove} />;
  const name = (
    <Text type={wide || small ? 'heading' : 'subheading'} aria-level={2} numberOfLines={1} style={small && !wide ? styles.grow : styles.title}>
      {title}
    </Text>
  );
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType={ON_WEB ? 'none' : 'fade'} onRequestClose={byKey} aria-label={title}>
      <View ref={all} style={[styles.fill, CLIPPED]}>
        <Animated.View ref={veilView} style={[styles.veil, ON_WEB && !calm && movedByBrowser('opacity'), veil]}>
          <Pressable aria-hidden tabIndex={-1} testID="outside" onPress={onClose} style={styles.fill} />
        </Animated.View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} pointerEvents="box-none" style={[styles.place, !wide && { paddingTop: Math.max(top, room.top) + space[28], paddingBottom: room.bottom }]}>
          <Animated.View ref={sheetView} onLayout={onLayout} style={[styles.sheet, !wide && !small && styles.big, ON_WEB && !calm && movedByBrowser('transform, opacity'), sheet]}>
            <View {...(!wide && panHandlers)} style={[styles.head, !wide && HELD, scrolled && styles.scrolled]}>
              {!wide && <View style={styles.handle} />}
              <View style={styles.bar}>
                {wide ? (
                  <>
                    {close}
                    {name}
                    <View style={styles.side}>{remove}</View>
                  </>
                ) : small ? (
                  <>
                    {name}
                    {remove}
                    <View style={styles.last}>{close}</View>
                  </>
                ) : (
                  <>
                    <View style={styles.left}>
                      <Press hover="none" role="button" aria-label={`Back to ${back}`} onPress={onClose} style={styles.back}>
                        {(hovered) => (
                          <>
                            <Icon name="back" color={hovered ? 'accentTextHover' : 'accentText'} />
                            <PressText hovered={hovered} type="bodyStrong">
                              {back}
                            </PressText>
                          </>
                        )}
                      </Press>
                    </View>
                    {name}
                    <View style={[styles.right, styles.last]}>{remove}</View>
                  </>
                )}
              </View>
            </View>
            <ScrollView
              ref={fields}
              style={wide || small ? styles.fields : styles.fill}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 4)}
            >
              {children}
            </ScrollView>
            {footer !== undefined && <View style={[styles.footer, !wide && { paddingBottom: Math.max(space[20], bottom + space[8]) }]}>{footer}</View>}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function IconButton({ name, label, color, hovered: second, disabled, onPress }: { name: IconName; label: string; color: ColorName; hovered: ColorName; disabled?: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" aria-label={label} disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.off]}>
      {(hovered) => <Icon name={name} color={hovered ? second : color} />}
    </Press>
  );
}

/** Safari on the iPhone puts the keyboard over the page, and moves what is seen. This is how much of the page isn't seen, over and under it. */
function useRoom() {
  const [room, setRoom] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const seen = ON_WEB ? window.visualViewport : undefined;
    if (!seen) return;
    const look = () => {
      // Zoomed in, the person moves around the page.
      const next = seen.scale > 1.01 ? { top: 0, bottom: 0 } : { top: Math.max(0, seen.offsetTop), bottom: Math.max(0, window.innerHeight - seen.offsetTop - seen.height) };
      setRoom((before) => (before.top === next.top && before.bottom === next.bottom ? before : next));
    };
    look();
    seen.addEventListener('resize', look);
    seen.addEventListener('scroll', look);
    return () => {
      seen.removeEventListener('resize', look);
      seen.removeEventListener('scroll', look);
    };
  }, []);
  return room;
}

/** The modal closes when Escape comes up, also when it went down to close an open dropdown. Then the window stays. */
function useEscape(close: () => void) {
  const own = useRef(false);
  useEffect(() => {
    if (!ON_WEB) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const at = event.target instanceof Element ? event.target : undefined;
      own.current = !event.isComposing && !at?.closest('option,[role=listbox]') && !(at instanceof HTMLSelectElement && isOpen(at));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  return () => {
    if (ON_WEB && !own.current) return;
    own.current = false;
    close();
  };
}

function isOpen(field: HTMLSelectElement) {
  try {
    return field.matches(':open');
  } catch {
    return false; // Not every browser knows it.
  }
}

/** Where the keyboard was before, such as on the line that opened it. */
function useFocusBack() {
  const [before] = useState(() => (ON_WEB ? (document.activeElement as HTMLElement | null) : null));
  useEffect(
    () => () => {
      if (before?.isConnected && (document.activeElement === null || document.activeElement === document.body)) before.focus({ preventScroll: true });
    },
    [],
  );
}

/** Unlike `hidden`, it can't be scrolled, which browsers do to show a field that is still under the screen. */
const CLIPPED = { overflow: ON_WEB ? 'clip' : 'hidden' } as unknown as ViewStyle;
const HELD = ON_WEB && ({ touchAction: 'none', userSelect: 'none' } as ViewStyle);

const useStyles = makeStyles(({ colors, wide }) => ({
  fill: { flex: 1 },
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.veil },
  place: { flex: 1, alignItems: 'center', justifyContent: wide ? 'center' : 'flex-end', ...(wide && { paddingVertical: space[32], paddingHorizontal: space[28] }) },
  sheet: wide
    ? { width: '100%', maxWidth: size.form, maxHeight: '100%', borderRadius: radius.sheet, backgroundColor: colors.card, overflow: 'hidden' }
    : { width: '100%', maxWidth: size.phone, maxHeight: '100%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.card },
  big: { flex: 1 },
  // The line under it is always there, so that nothing moves when it appears.
  head: { borderBottomWidth: 1, borderBottomColor: 'transparent', paddingHorizontal: space[16], paddingTop: wide ? space[16] : 10, paddingBottom: wide ? space[12] : 6 },
  scrolled: { borderBottomColor: colors.line },
  handle: { alignSelf: 'center', width: 40, height: 5, marginBottom: space[4], borderRadius: radius.bar, backgroundColor: colors.controlEdge },
  bar: { flexDirection: 'row', alignItems: 'center', gap: wide ? 0 : space[8], minHeight: wide ? size.touch : size.control },
  title: { flexShrink: 1, textAlign: 'center', ...(wide && { flexGrow: 1 }) },
  grow: { flex: 1 },
  side: { width: size.touch },
  left: { flexGrow: 1, flexBasis: 88, alignItems: 'flex-start' },
  right: { flexGrow: 1, flexBasis: 88, alignItems: 'flex-end' },
  last: { marginRight: -space[8] },
  back: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: size.touch, paddingRight: space[8] },
  icon: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
  fields: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space[20], paddingVertical: space[12], paddingHorizontal: wide ? space[28] : space[16] },
  footer: { gap: space[12], paddingTop: wide ? space[16] : space[12], paddingHorizontal: wide ? space[28] : space[16], paddingBottom: space[28] },
}));
