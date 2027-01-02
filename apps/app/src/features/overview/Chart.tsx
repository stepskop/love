import { formatMoney, yearOf, type PlanPeriod } from '@love/core';
import { useContext, useEffect, useRef, type ComponentRef } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, View, type PointerEvent as MoveEvent } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { chosen } from '../../ui/choice';
import { makeStyles, radius, space, Stripes, Text, useMoved, useTheme } from '../../ui';
import { CURRENCY, shortName } from '../items/items';
import { SlidingPage } from '../navigation/sliding';
import { columnsOf, IN, inWholeThousands, OUT, periodName, type Bar, type Span } from './overview';

const HEIGHT = { wide: 260, narrow: 190 };
/** Bars don't get wider than this when there are only a few. */
const WIDEST = 64;
const GAP = 2;
/** How much of an empty chart is above the line. */
const EMPTY_ABOVE = 0.7;
/** Of one character under a column. */
const LETTER = 7;
/** The phone has space for this many names. In a longer range, some are left out. */
const MOST_NAMES = 18;

interface ChartProps {
  periods: PlanPeriod[];
  /** Months after it are a projection. */
  year: number;
  /** The current month. */
  now: string;
  months: Span | undefined;
  /** What the page is about. It can be only pointed at. */
  shown: string;
  picked: string | undefined;
  onPick(period: string): void;
  onPoint(period: string, inside: boolean): void;
}

/** Whether the mouse really moved. When a form closes, a column can appear under a mouse that didn't, and that isn't pointing at it. */
function useMouse() {
  const last = useRef<{ x: number; y: number }>(undefined);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onMove = ({ clientX, clientY }: MouseEvent) => void (last.current = { x: clientX, y: clientY });
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  // The window hears about a move after what is in it.
  return ({ nativeEvent: { clientX, clientY, pointerType } }: MoveEvent) => pointerType === 'mouse' && (clientX !== last.current?.x || clientY !== last.current.y);
}

/**
 * Money in above the line and out below it, on one scale. On a wide screen, free money is written
 * under each column. On the phone all columns fit, and a finger can slide over them.
 */
export function Chart({ periods, year, now, months, shown, picked, onPick, onPoint }: ChartProps) {
  const styles = useStyles();
  const { wide, scale: themeScale } = useTheme();
  const slide = useSlide(periods, onPick);
  const moved = useMouse();
  const height = (wide ? HEIGHT.wide : HEIGHT.narrow) * themeScale;
  // Deductions can be more than the income of a month. There is nothing to draw then.
  const barsOf = (all: typeof IN, period: PlanPeriod) => all.map(([bar, size]) => [bar, Math.max(0, size(period))] as const).filter(([, minor]) => minor > 0);
  const most = (all: typeof IN) => Math.max(0, ...periods.map((period) => barsOf(all, period).reduce((sum, [, minor]) => sum + minor, 0)));
  const [up, down] = [most(IN), most(OUT)];
  const scale = height / Math.max(up + down, 1);
  const letters = Math.max(...periods.map(({ freeMoney }) => inWholeThousands(freeMoney).length));
  const minWidth = wide ? Math.max(26, letters * LETTER + space[4]) * themeScale : 0;
  const isProjected = ({ period }: PlanPeriod) => yearOf(period) > year;
  const planned = periods.filter((period) => !isProjected(period)).length;
  const projected = periods.length - planned;
  const names = namesUnder(periods.map(({ period }) => period), wide, shown);

  // The highlight slides to the picked column, and doesn't follow the mouse. In another range the bars move into the new ones, and new bars grow.
  const drawn = useRef(false);
  useEffect(() => void (drawn.current = true), []);
  const width = useMoved(100 / periods.length);
  const left = useMoved((periods.findIndex(({ period }) => period === picked) * 100) / periods.length);
  const highlight = useAnimatedStyle(() => ({ left: `${left.value}%`, width: `${width.value}%` }));
  const [above, below] = [useMoved(up * scale + 3 * GAP), useMoved(down * scale + 3 * GAP)];
  const upHeight = useAnimatedStyle(() => ({ height: above.value }));
  const downHeight = useAnimatedStyle(() => ({ height: below.value }));

  const columns = (
    <View style={styles.columns}>
      {projected > 0 && <View style={[styles.projected, { left: `${(planned * 100) / periods.length}%` }]} />}
      <Animated.View style={[styles.highlight, highlight]} />
      {periods.map((period, i) => {
        const name = period.period;
        const on = name === shown;
        const pale = isProjected(period);
        const bars = (all: typeof IN) => barsOf(all, period).map(([bar, minor]) => <Segment key={bar} bar={bar} height={minor * scale} grows={drawn.current} />);
        return (
          <Pressable
            key={i}
            role="button"
            aria-label={`${periodName(name, year, months)}, ${pale ? 'projected ' : ''}free money ${formatMoney({ minor: period.freeMoney, currency: CURRENCY })}`}
            {...chosen(name === picked)}
            aria-current={now.startsWith(name) ? 'date' : undefined}
            onPress={() => onPick(name)}
            // Every move and not only the first one, so that a month is never missed.
            onPointerMove={wide ? (event) => moved(event) && onPoint(name, true) : undefined}
            onHoverOut={wide ? () => onPoint(name, false) : undefined}
            style={[styles.column, { minWidth }]}
          >
            {i > 0 && <View style={styles.reach} />}
            <Animated.View style={[styles.up, pale && styles.pale, upHeight]}>{bars(IN)}</Animated.View>
            <View style={styles.line} />
            <Animated.View style={[styles.down, pale && styles.pale, downHeight]}>{bars(OUT)}</Animated.View>
            <View style={[styles.name, on && styles.nameOn]}>
              <Text type="small" strong color={on ? 'onInk' : 'ink'} style={styles.center} numberOfLines={wide ? 2 : 1}>
                {names[i]}
              </Text>
            </View>
            {wide && (
              <Text type="small" strong color={period.freeMoney < 0 ? 'loss' : 'profit'} numberOfLines={1}>
                {inWholeThousands(period.freeMoney)}
              </Text>
            )}
            {now.startsWith(name) && <View style={styles.now} />}
          </Pressable>
        );
      })}
    </View>
  );
  if (!wide) {
    return (
      <View {...slide} style={styles.slide}>
        {columns}
      </View>
    );
  }
  return (
    <ScrollView horizontal contentContainerStyle={styles.scrolled} showsHorizontalScrollIndicator={false}>
      <View style={styles.fill}>
        {projected > 0 && (
          <View style={styles.columns}>
            {planned > 0 && (
              <View style={{ flex: planned, minWidth: planned * minWidth }}>
                <Text type="small" strong style={styles.phase}>
                  Plan
                </Text>
              </View>
            )}
            <View style={{ flex: projected, minWidth: projected * minWidth }}>
              <Text type="small" strong color="inkSoft" numberOfLines={1} style={styles.phase}>
                Projected
              </Text>
            </View>
          </View>
        )}
        {columns}
      </View>
    </ScrollView>
  );
}

/** The names of months or years, short enough for their columns. */
function namesUnder(periods: string[], wide: boolean, shown?: string): string[] {
  const severalYears = yearOf(periods[0]!) !== yearOf(periods.at(-1)!);
  const every = Math.ceil(periods.length / MOST_NAMES);
  return periods.map((period, i) => {
    const isYear = period.length === 4;
    if (!wide) return i % every > 0 && period !== shown ? ' ' : isYear ? `’${period.slice(2)}` : shortName(period)[0]!;
    if (isYear || !severalYears) return isYear ? period : shortName(period);
    return `${shortName(period)}\n${i === 0 || period.endsWith('-01') ? yearOf(period) : ' '}`;
  });
}

/** The chart of a range without data: its columns and the line stay, and a message is where the bars would be. */
export function EmptyChart({ span, now, title, text }: { span: Span; now: string; title: string; text: string }) {
  const styles = useStyles();
  const { wide, scale } = useTheme();
  const periods = columnsOf(span);
  const names = namesUnder(periods, wide);
  const height = (wide ? HEIGHT.wide : HEIGHT.narrow) * scale + 6 * GAP;
  return (
    <View>
      <View style={[styles.message, { height: height * EMPTY_ABOVE }]}>
        <Text strong style={styles.center}>
          {title}
        </Text>
        <Text color="inkMuted" style={styles.center}>
          {text}
        </Text>
      </View>
      <View aria-hidden style={styles.columns}>
        {periods.map((period, i) => (
          <View key={period} style={[styles.column, styles.emptyColumn]}>
            <View style={styles.line} />
            <View style={{ height: height * (1 - EMPTY_ABOVE) }} />
            {/* The space of the numbers, which are under the names when there is data. */}
            {wide && <Text type="small"> </Text>}
            <View style={styles.name}>
              <Text type="small" strong color="inkMuted" style={styles.center} numberOfLines={wide ? 2 : 1}>
                {names[i]}
              </Text>
            </View>
            {now.startsWith(period) && <View style={styles.now} />}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Picks the column under the finger. Moving up or down still scrolls the page. */
function useSlide(periods: PlanPeriod[], onPick: (period: string) => void) {
  const latest = useRef({ periods, onPick });
  latest.current = { periods, onPick };
  const last = useRef('');
  const area = useRef({ x: 0, width: 1 });
  const view = useRef<ComponentRef<typeof View>>(null);
  const keep = useContext(SlidingPage)?.sliding.keep;
  const responder = useRef(
    PanResponder.create({
      // Not for sliding to another page.
      onStartShouldSetPanResponderCapture: () => {
        keep?.();
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy),
      onPanResponderGrant: () => {
        last.current = '';
        view.current?.measureInWindow((x, _y, width) => {
          area.current = { x, width };
        });
      },
      onPanResponderMove: (_, { moveX }) => {
        const { periods, onPick } = latest.current;
        const { x, width } = area.current;
        const at = Math.floor(((moveX - x) / width) * periods.length);
        const { period } = periods[Math.min(Math.max(at, 0), periods.length - 1)]!;
        if (period === last.current) return;
        last.current = period;
        onPick(period);
      },
      onPanResponderTerminationRequest: () => false,
    }),
  );
  return { ref: view, ...responder.current.panHandlers };
}

function Segment({ bar, height, grows }: { bar: Bar; height: number; grows: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  // Something small is still something.
  const to = Math.max(2, height - GAP);
  const shown = useMoved(to, grows ? 0 : to);
  const size = useAnimatedStyle(() => ({ height: shown.value }));
  if (bar === 'dashed') return <Animated.View style={[styles.bar, styles.dashed, size]} />;
  if (bar === 'stripes') {
    return (
      <Animated.View style={[styles.bar, styles.striped, size]}>
        <Stripes width={WIDEST} height={HEIGHT.wide} />
      </Animated.View>
    );
  }
  return <Animated.View style={[styles.bar, { backgroundColor: colors[bar] }, size]} />;
}

/** The color of a part of the chart, beside its name. */
export function Swatch({ bar }: { bar: Bar }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (bar === 'dashed') return <View style={[styles.key, styles.dashed]} />;
  if (bar === 'stripes') {
    return (
      <View style={[styles.key, styles.striped]}>
        <Stripes width={space[14]} height={space[14]} />
      </View>
    );
  }
  return <View style={[styles.key, { backgroundColor: colors[bar] }]} />;
}

/** Whether something is after the planned year. */
export const hasProjection = (periods: PlanPeriod[], year: number) => periods.some(({ period }) => yearOf(period) > year);

const useStyles = makeStyles(({ colors, wide }) => ({
  scrolled: { flexGrow: 1 },
  fill: { flexGrow: 1 },
  // Without it, a mobile browser would take the finger for scrolling.
  slide: Platform.OS === 'web' ? ({ touchAction: 'pan-y', userSelect: 'none' } as object) : {},
  columns: { flexDirection: 'row' },
  phase: { paddingHorizontal: space[8], paddingBottom: space[4] },
  center: { textAlign: 'center' },
  column: { flex: 1, alignItems: 'center', paddingTop: space[8], paddingBottom: space[12], borderRadius: radius.row },
  // Columns end between two pixels, where some browsers find neither of them. So each one starts a bit over the one before.
  reach: { position: 'absolute', top: 0, bottom: 0, left: -1, right: 0 },
  // The space above a column is over the message here.
  emptyColumn: { paddingTop: 0 },
  message: { marginTop: space[8], alignItems: 'center', justifyContent: 'center', gap: space[4], paddingHorizontal: space[12] },
  projected: { position: 'absolute', top: 0, bottom: 0, right: 0, borderRadius: radius.row, backgroundColor: colors.page },
  highlight: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.row, backgroundColor: colors.accentTint },
  up: { width: '100%', paddingHorizontal: wide ? space[8] : GAP, alignItems: 'center', justifyContent: 'flex-end', gap: GAP, paddingBottom: GAP },
  down: { width: '100%', paddingHorizontal: wide ? space[8] : GAP, alignItems: 'center', gap: GAP, paddingTop: GAP },
  pale: { opacity: 0.55 },
  line: { width: '100%', height: 1, backgroundColor: colors.controlEdge },
  bar: { width: '100%', maxWidth: WIDEST, borderRadius: radius.bar, overflow: 'hidden' },
  striped: { backgroundColor: colors.buttonQuiet },
  dashed: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.chartOnce },
  name: { marginTop: space[8], marginBottom: space[4], paddingVertical: 2, paddingHorizontal: wide ? space[8] : space[4], minWidth: wide ? undefined : 24, borderRadius: radius.chip },
  // Below the column, so that all names stay in one line.
  now: { position: 'absolute', bottom: space[4], width: space[4], height: space[4], borderRadius: radius.pill, backgroundColor: colors.accent },
  nameOn: { backgroundColor: colors.ink },
  key: { width: space[14], height: space[14], borderRadius: radius.bar, overflow: 'hidden' },
}));
