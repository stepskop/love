import { yearOf, type Month } from '@love/core';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icon, makeStyles, Press, radius, Select, size, space, Text, useTheme } from '../../ui';
import { monthName } from './items';

interface PickedMonthProps {
  /** What the sum is, before the name of the month: "In the bank in". Only on a wide screen. */
  intro?: string;
  picked: Month;
  firstYear: number;
  lastYear: number;
  /** The same month of another year. */
  onYear(year: number): void;
  /** Its sum. */
  children: ReactNode;
}

/**
 * The top of a chart with the months of one year: the picked month, its sum, and another year. A wide
 * screen has arrows. On the phone the name of the month opens a list of years, which the owner chose.
 */
export function PickedMonth({ intro, children, ...props }: PickedMonthProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { picked, firstYear, lastYear, onYear } = props;
  const name = (
    <Text color="inkMuted" role="heading" aria-level={2}>
      {wide && intro ? `${intro} ${monthName(picked)}` : monthName(picked)}
    </Text>
  );
  if (wide) {
    return (
      <View style={styles.top}>
        <View style={styles.month}>
          {name}
          {children}
        </View>
        <Arrows {...props} />
      </View>
    );
  }
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => String(firstYear + i));
  return (
    <View style={styles.under}>
      <View style={styles.list}>
        <Select label="Year" hideLabel value={picked.slice(0, 4)} options={years.map((year) => ({ value: year, label: year }))} onChange={(year) => onYear(Number(year))}>
          <View style={styles.name}>
            {name}
            <Icon name="open" />
          </View>
        </Select>
      </View>
      {children}
    </View>
  );
}

/** The year, with the one before and the one after it. */
function Arrows({ picked, onYear, firstYear, lastYear }: Omit<PickedMonthProps, 'intro' | 'children'>) {
  const styles = useStyles();
  const year = yearOf(picked);
  const step = (to: number, label: string, icon: 'back' | 'forward') => {
    const off = to < firstYear || to > lastYear;
    return (
      <Press hover="shade" role="button" aria-label={label} disabled={off} onPress={() => onYear(to)} style={[styles.step, off && styles.off]}>
        <Icon name={icon} />
      </Press>
    );
  };
  return (
    <View style={styles.years}>
      {step(year - 1, 'Previous year', 'back')}
      <View style={styles.year}>
        <Text type="subheading" role="status">
          {String(year)}
        </Text>
      </View>
      {step(year + 1, 'Next year', 'forward')}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[12] },
  month: { flexShrink: 1 },
  years: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  year: { minWidth: size.large, alignItems: 'center' },
  step: { width: size.touch, height: size.touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.field },
  off: { opacity: 0.4 },
  // The name is easy to hit, but takes no more room than its line. Android needs the room to be inside what is around it.
  under: { marginTop: -space[12] },
  list: { alignSelf: 'flex-start', marginBottom: -space[12] },
  name: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingVertical: space[12] },
}));
