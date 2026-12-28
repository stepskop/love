import { Pressable, View } from 'react-native';

import { chosen, type Option } from './choice';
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

/** One of two to four fixed options that change a setting. To change what is shown, use FilterPills. */
export function TabSwitch<T extends string>({ label, value, options, onChange }: OneOf<T>) {
  const styles = useStyles();
  return (
    <View role="group" aria-label={label} style={styles.track}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable key={option.value} role="button" {...chosen(on)} onPress={() => onChange(option.value)} style={[styles.tab, on && styles.on]}>
            <Text type="bodyStrong" color={on ? 'onInk' : 'ink'} style={styles.label}>
              {option.label}
            </Text>
          </Pressable>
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
          <Pressable
            key={option.value}
            role="button"
            {...chosen(on)}
            onPress={() => onChange(option.value)}
            style={[styles.pill, on && styles.on]}
          >
            <Text type="bodyStrong" color={on ? 'onInk' : 'ink'}>
              {option.label}
            </Text>
          </Pressable>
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
  tab: { flex: 1, minHeight: size.touch, paddingHorizontal: space[8], borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center' },
  label: { textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { minHeight: size.touch, paddingHorizontal: space[16], borderRadius: radius.pill, justifyContent: 'center', backgroundColor: colors.field },
  on: { backgroundColor: colors.ink },
}));
