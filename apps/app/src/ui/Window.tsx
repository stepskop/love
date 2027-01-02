import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ColorName } from './colors';
import { Icon, type IconName } from './Icon';
import { byGesture, goAwayOnWeb, movedByBrowser, useKeyboard } from './motion';
import { Press, PressText } from './Press';
import { useRoom } from './room';
import { useSheet } from './sheet';
import { tell } from './tell';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { TITLE_BAR } from './titleBar';
import { radius, size, space } from './tokens';

/** Closes a window. In the apps, it first leaves the screen and then calls `then`. Missing while there is no window. */
export type SendAway = (then: () => void) => void;

export interface WindowProps {
  title: string;
  /** The name of the page behind it. The way back on the phone. */
  back: string;
  /** On the phone, only as high as its content. For one or two fields. */
  small?: boolean;
  /** The cross, the way back, Escape, pressing outside and pulling it down. It may stay open, for a question. */
  onClose(): void;
  /** For a window that doesn't always close with `onClose`, or also closes without it, such as a form. It gets what closes the window. */
  sendAway?: RefObject<SendAway | undefined>;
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
/** More than the height of any keyboard of a phone. */
const UNDER = 600;
/** How far a window rises when it opens. */
const RISE = 16;
/** How long a pull-up that was pulled down has to close, before it comes back up. */
const CLOSES_IN_MS = 100;

/** Over the page, never inside a list: a pull-up as wide as the screen on the phone, a window on everything wider. The page behind stays where it was. */
export function Window({ title, back, small = false, onClose: closed, sendAway, onRemove, removeLabel = 'Remove', busy = false, footer, mistakes = 0, children }: WindowProps) {
  const styles = useStyles();
  const { phone, scale } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const calm = useReducedMotion();
  const room = useRoom();
  const [scrolled, setScrolled] = useState(false);
  const comeBack = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The apps show a modal a moment after it is drawn, and its way up would already be over.
  const [shown, setShown] = useState(ON_WEB);
  const [leaves, setLeaves] = useState(false);
  const gone = useRef(false);
  // While it leaves, the keyboard goes too, or comes back for a moment after a question. Neither moves it then.
  const keyboard = useKeyboard(gone);
  const { down, sheetView, veilView, panHandlers, onLayout, back: settle, sendAway: lower } = useSheet(shown, () => {
    // First, because closing stops it.
    comeBack.current = setTimeout(settle, CLOSES_IN_MS);
    onClose();
  }, keyboard);
  useEffect(() => () => clearTimeout(comeBack.current), []);
  const leave: SendAway = (then) => {
    if (ON_WEB) return then();
    if (gone.current) return;
    gone.current = true;
    clearTimeout(comeBack.current);
    setLeaves(true);
    Keyboard.dismiss();
    lower(then);
  };
  useEffect(() => {
    tell(`window ${title} shown=${shown} leaves=${leaves}`);
    return () => tell(`window ${title} ends`);
  }, [shown, leaves]);
  const latest = useRef(leave);
  latest.current = leave;
  useLayoutEffect(() => {
    if (!sendAway) return;
    sendAway.current = (then) => latest.current(then);
    return () => void (sendAway.current = undefined);
  }, [sendAway]);
  const onClose = () => {
    if (!sendAway) return leave(closed);
    // Before a question opens, or an iPhone would bring the keyboard back after it.
    if (!ON_WEB) Keyboard.dismiss();
    closed();
  };

  const rise = RISE * scale;
  const sheet = useAnimatedStyle(() => (phone ? { opacity: 1, transform: [{ translateY: `${down.value * 100}%` }, { translateY: down.value * keyboard.value }] } : { opacity: 1 - down.value, transform: [{ translateY: down.value * rise }] }), [phone, rise]);
  const bottomSpace = phone ? room.bottom : space[32] * scale;
  const above = useAnimatedStyle(() => ({ paddingBottom: bottomSpace + keyboard.value }), [bottomSpace]);
  const veil = useAnimatedStyle(() => ({ opacity: 1 - down.value }));

  // In a browser it is gone from the app at once, and a copy of it leaves the screen. The apps can't copy it, so there it leaves first (`leave`).
  const all = useRef<ComponentRef<typeof View>>(null);
  const leaving = useRef(() => {});
  leaving.current = () => {
    if (calm || (phone && byGesture())) return;
    goAwayOnWeb(all.current, { sheet: sheetView.current, veil: veilView.current }, phone ? { transform: 'translateY(100%)' } : { opacity: 0, transform: `translateY(${rise}px)` });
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
    <Text type={phone ? 'subheading' : 'heading'} aria-level={2} numberOfLines={1} style={[styles.title, (!phone || small) && styles.between]}>
      {title}
    </Text>
  );
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onShow={() => setShown(true)} onRequestClose={byKey} aria-label={title}>
      <View ref={all} pointerEvents={leaves ? 'none' : 'auto'} style={[styles.fill, CLIPPED]}>
        <Animated.View ref={veilView} style={[styles.veil, ON_WEB && !calm && movedByBrowser('opacity'), veil]}>
          <Pressable aria-hidden tabIndex={-1} testID="outside" onPress={onClose} style={styles.fill} />
        </Animated.View>
        <Animated.View pointerEvents="box-none" style={[styles.place, phone ? { paddingTop: Math.max(top, room.top, TITLE_BAR) + space[28] } : TITLE_BAR > 0 && { paddingTop: TITLE_BAR + space[8] }, above]}>
          <Animated.View ref={sheetView} onLayout={onLayout} style={[styles.sheet, phone && !small && styles.big, ON_WEB && !calm && movedByBrowser('transform, opacity'), sheet]}>
            {phone && !ON_WEB && <View style={styles.under} />}
            <View {...(phone && panHandlers)} style={[styles.head, phone && HELD, scrolled && styles.scrolled]}>
              {phone && <View style={styles.handle} />}
              <View style={styles.bar}>
                {!phone || small ? (
                  <>
                    <View style={styles.side}>{close}</View>
                    {name}
                    <View style={styles.side}>{remove}</View>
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
              style={!phone || small ? styles.fields : styles.fill}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 4)}
            >
              {children}
            </ScrollView>
            {footer !== undefined && <View style={[styles.footer, phone && { paddingBottom: Math.max(space[20], bottom + space[8]) }]}>{footer}</View>}
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export function IconButton({ name, label, color, hovered: second, disabled, onPress }: { name: IconName; label: string; color: ColorName; hovered: ColorName; disabled?: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" aria-label={label} disabled={disabled} onPress={onPress} style={[styles.icon, disabled && styles.off]}>
      {(hovered) => <Icon name={name} color={hovered ? second : color} />}
    </Press>
  );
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

const useStyles = makeStyles(({ colors, wide, phone }) => ({
  fill: { flex: 1 },
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.veil },
  place: { flex: 1, alignItems: 'center', justifyContent: phone ? 'flex-end' : 'center', ...(!phone && { paddingVertical: space[32], paddingHorizontal: space[28] }) },
  sheet: phone
    ? { width: '100%', maxHeight: '100%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, backgroundColor: colors.card }
    : { width: '100%', maxWidth: wide ? size.form : size.phone, maxHeight: '100%', borderRadius: radius.sheet, backgroundColor: colors.card, overflow: 'hidden' },
  big: { flex: 1 },
  // Behind the keyboard, which has round corners and doesn't move exactly like the form.
  under: { position: 'absolute', top: radius.sheet, left: 0, right: 0, bottom: -UNDER, backgroundColor: colors.card },
  // The line under it is always there, so that nothing moves when it appears.
  head: { borderBottomWidth: 1, borderBottomColor: 'transparent', paddingHorizontal: space[16], paddingTop: phone ? 10 : space[16], paddingBottom: phone ? 6 : space[12] },
  scrolled: { borderBottomColor: colors.line },
  handle: { alignSelf: 'center', width: 40, height: 5, marginBottom: space[4], borderRadius: radius.bar, backgroundColor: colors.controlEdge },
  bar: { flexDirection: 'row', alignItems: 'center', gap: phone ? space[8] : 0, minHeight: phone ? size.control : size.touch },
  title: { flexShrink: 1, textAlign: 'center' },
  between: { flexGrow: 1 },
  side: { width: size.touch, marginHorizontal: phone ? -space[8] : 0 },
  left: { flexGrow: 1, flexBasis: 88, alignItems: 'flex-start' },
  right: { flexGrow: 1, flexBasis: 88, alignItems: 'flex-end' },
  last: { marginRight: -space[8] },
  back: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: size.touch, paddingRight: space[8] },
  icon: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
  fields: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space[20], paddingVertical: space[12], paddingHorizontal: phone ? space[16] : space[28] },
  footer: { gap: space[12], paddingTop: phone ? space[12] : space[16], paddingHorizontal: phone ? space[16] : space[28], paddingBottom: space[28] },
}));
