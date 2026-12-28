import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { chosen, type Option } from './choice';
import { useMoved } from './motion';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

interface OneOf<T extends string> {
  /** For screen readers, such as "Repeats". */
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange(value: T): void;
}

/** One of two to four fixed options that change a setting. Its color slides to the chosen one. To change what is shown, use FilterPills. */
export function TabSwitch<T extends string>({ label, value, options, onChange }: OneOf<T>) {
  const styles = useStyles();
  const part = 100 / options.length;
  const at = useMoved(options.findIndex((option) => option.value === value) * part);
  const place = useAnimatedStyle(() => ({ left: `${at.value}%` }));
  return (
    <View role="group" aria-label={label} style={styles.track}>
      <View style={styles.places}>
        <Animated.View style={[styles.place, { width: `${part}%` }, place]}>
          <View style={styles.color} />
        </Animated.View>
      </View>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press hover={on ? 'none' : 'shade'} key={option.value} role="button" {...chosen(on)} onPress={() => onChange(option.value)} style={styles.tab}>
            <Text type="bodyStrong" color={on ? 'onInk' : 'ink'} style={styles.label}>
              {option.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

/** Round buttons that change what is shown: such as invoice filters. Exactly one is on. For time ranges, use RangePills. */
export function FilterPills<T extends string>({ label, value, options, onChange }: OneOf<T>) {
  const styles = useStyles();
  return (
    <View role="group" aria-label={label} style={styles.pills}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Press
            hover={on ? 'none' : 'shade'}
            key={option.value}
            role="button"
            {...chosen(on)}
            onPress={() => onChange(option.value)}
            style={[styles.pill, on && styles.on]}
          >
            <Text type="bodyStrong" color={on ? 'onInk' : 'ink'}>
              {option.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  track: {
    flexDirection: 'row',
    gap: space[4],
    padding: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.field,
    width: wide ? size.switchWidth : '100%',
    maxWidth: '100%',
  },
  // One gap wider than the options, so that each one has the same part of it.
  places: { position: 'absolute', top: space[4], bottom: space[4], left: space[4], right: 0, pointerEvents: 'none' },
  place: { position: 'absolute', top: 0, bottom: 0, paddingRight: space[4] },
  color: { flex: 1, borderRadius: radius.pill, backgroundColor: colors.ink },
  tab: { flex: 1, minHeight: size.touch, paddingHorizontal: space[8], borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center' },
  label: { textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { minHeight: size.touch, paddingHorizontal: space[16], borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.field },
  on: { backgroundColor: colors.ink },
}));
