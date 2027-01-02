import { formatMoney, type Month, type SpendingMonth } from '@love/core';
import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { chosen } from '../../ui/choice';
import { makeStyles, radius, space, Text, useMoved, useTheme } from '../../ui';
import { CURRENCY, inThousands, monthName, shortName } from '../items/items';
import { Segment, useSlide } from '../overview/Chart';
import { inWholeThousands } from '../overview/overview';

const HEIGHT = { wide: 150, narrow: 110 };
const GAP = 2;

/** From 100 thousand without decimals, which have no room over a column. */
const label = (minor: number) => (minor < 10_000_000 ? inThousands(minor) : inWholeThousands(minor));

interface MonthsChartProps {
  /** The months of one year. */
  months: SpendingMonth[];
  picked: Month;
  now: Month;
  onPick(month: Month): void;
}

/** What is paid in each month of a year, with the one-time part on top. On the phone, a finger can slide over it. */
export function MonthsChart({ months, picked, now, onPick }: MonthsChartProps) {
  const styles = useStyles();
  const { wide, scale } = useTheme();
  const slide = useSlide(months.map(({ month }) => month), onPick);
  const height = (wide ? HEIGHT.wide : HEIGHT.narrow) * scale;
  const most = Math.max(1, ...months.map(({ regular, oneTime }) => regular + oneTime));
  const part = 100 / months.length;

  // Bars grow and shrink into another year, and the color slides to the picked month.
  const drawn = useRef(false);
  useEffect(() => void (drawn.current = true), []);
  const left = useMoved(months.findIndex(({ month }) => month === picked) * part);
  const highlight = useAnimatedStyle(() => ({ left: `${left.value}%` }));

  return (
    <View role="group" aria-label={`Months of ${picked.slice(0, 4)}`} {...(!wide && slide)} style={[styles.columns, !wide && slide.style]}>
      <Animated.View style={[styles.highlight, { width: `${part}%` }, highlight]} />
      {months.map(({ month, regular, oneTime }, i) => {
        const on = month === picked;
        const color = on ? 'ink' : 'inkMuted';
        return (
          <Pressable
            key={i}
            role="button"
            aria-label={`${monthName(month)}, ${formatMoney({ minor: regular + oneTime, currency: CURRENCY })}${oneTime > 0 ? `, one-time ${formatMoney({ minor: oneTime, currency: CURRENCY })}` : ''}`}
            {...chosen(on)}
            aria-current={month === now ? 'date' : undefined}
            onPress={() => onPick(month)}
            style={styles.column}
          >
            {wide && (
              <Text type="small" strong color={color} numberOfLines={1}>
                {label(regular + oneTime)}
              </Text>
            )}
            <View style={[styles.bars, { height }]}>
              {oneTime > 0 && <Segment bar="chartOnce" height={(oneTime / most) * height} grows={drawn.current} />}
              {regular > 0 && <Segment bar="chartSpending" height={(regular / most) * height} grows={drawn.current} />}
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

const useStyles = makeStyles(({ colors, wide }) => ({
  columns: { flexDirection: 'row' },
  highlight: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.row, backgroundColor: colors.accentTint },
  column: { flex: 1, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 14, paddingHorizontal: wide ? space[12] : 4 },
  bars: { width: '100%', maxWidth: 44, justifyContent: 'flex-end', gap: GAP },
  // The same dot as on the Overview.
  now: { position: 'absolute', bottom: 5, width: space[4], height: space[4], borderRadius: radius.pill, backgroundColor: colors.accent },
}));
