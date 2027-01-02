import { formatMoney, type Month } from '@love/core';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { chosen } from '../../ui/choice';
import { makeStyles, radius, space, Text, useMoved, useTheme } from '../../ui';
import { CURRENCY, inThousands, monthName, shortName } from '../items/items';
import { Segment, Swatch, useSlide, type ChartBar } from '../overview/Chart';
import { inWholeThousands } from '../overview/overview';

const HEIGHT = { wide: 150, narrow: 110 };
const GAP = 2;

/** From 100 thousand without decimals, which have no room over a column. */
const label = (minor: number) => (minor < 10_000_000 ? inThousands(minor) : inWholeThousands(minor));

/** A month of the chart. */
export interface Column {
  month: Month;
  /** What is written over it. */
  total: number;
  /** From the top. What is 0 or less isn't drawn. */
  parts: [ChartBar, number][];
  /** What a screen reader says after the total. */
  more?: string;
}

interface MonthsChartProps {
  /** The months of one year. */
  months: Column[];
  picked: Month;
  now: Month;
  onPick(month: Month): void;
}

/** The months of a year, for Expenses and Incomes. On the phone, a finger can slide over it. */
export function MonthsChart({ months, picked, now, onPick }: MonthsChartProps) {
  const styles = useStyles();
  const { wide, scale } = useTheme();
  const slide = useSlide(months.map(({ month }) => month), onPick);
  const height = (wide ? HEIGHT.wide : HEIGHT.narrow) * scale;
  const most = Math.max(1, ...months.map(({ parts }) => parts.reduce((sum, [, minor]) => sum + Math.max(0, minor), 0)));
  const part = 100 / months.length;

  // Bars grow and shrink into another year, and the color slides to the picked month.
  const drawn = useRef(false);
  useEffect(() => void (drawn.current = true), []);
  const left = useMoved(months.findIndex(({ month }) => month === picked) * part);
  const highlight = useAnimatedStyle(() => ({ left: `${left.value}%` }));

  return (
    <View role="group" aria-label={`Months of ${picked.slice(0, 4)}`} {...(!wide && slide)} style={[styles.columns, !wide && slide.style]}>
      <Animated.View style={[styles.highlight, { width: `${part}%` }, highlight]} />
      {months.map(({ month, total, parts, more }, i) => {
        const on = month === picked;
        const color = on ? 'ink' : 'inkMuted';
        return (
          <Pressable
            key={i}
            role="button"
            aria-label={`${monthName(month)}, ${formatMoney({ minor: total, currency: CURRENCY })}${more ? `, ${more}` : ''}`}
            {...chosen(on)}
            aria-current={month === now ? 'date' : undefined}
            onPress={() => onPick(month)}
            style={styles.column}
          >
            {wide && (
              <Text type="small" strong color={color} numberOfLines={1}>
                {label(total)}
              </Text>
            )}
            <View style={[styles.bars, { height }]}>
              {parts.map(([bar, minor]) => minor > 0 && <Segment key={bar} bar={bar} height={(minor / most) * height} grows={drawn.current} />)}
            </View>
            <Text type="small" color={color} numberOfLines={1}>
              {wide ? shortName(month) : shortName(month)[0]}
            </Text>
            {month === now && <View style={styles.now} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/** What a color of the chart is, in the picked month. In two lines on the phone, where long amounts beside each other would sometimes fit and sometimes not. */
export function Key({ bar, name, minor }: { bar: ChartBar; name: string; minor: number }) {
  const styles = useStyles();
  const { wide } = useTheme();
  return (
    <View style={styles.key}>
      <Swatch bar={bar} />
      <Text type="small" color="inkSoft">
        {name}
        {wide ? ', ' : '\n'}
        {formatMoney({ minor, currency: CURRENCY })}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  columns: { flexDirection: 'row' },
  key: { flexDirection: 'row', alignItems: 'center', gap: space[8], ...(!wide && { flex: 1 }) },
  highlight: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.row, backgroundColor: colors.accentTint },
  column: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 14, paddingHorizontal: wide ? space[12] : 4 },
  bars: { width: '100%', maxWidth: 44, justifyContent: 'flex-end', gap: GAP },
  // The same dot as on the Overview.
  now: { position: 'absolute', bottom: 5, width: space[4], height: space[4], borderRadius: radius.pill, backgroundColor: colors.accent },
}));
