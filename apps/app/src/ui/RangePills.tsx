import { View } from 'react-native';

import { chosen } from './choice';
import { Icon, type IconName } from './Icon';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

/** With a short label such as "+6M", or an icon. */
export type Range<T extends string> = {
  value: T;
  /** For screen readers, such as "Next 6 months". */
  fullLabel: string;
} & ({ label: string; icon?: undefined } | { icon: IconName; label?: undefined });

interface RangePillsProps<T extends string> {
  /** For screen readers, such as "Range". */
  label: string;
  value: T;
  options: readonly Range<T>[];
  onChange(value: T): void;
}

/** The time range, in one line under its chart. Only the chosen one has a background. */
export function RangePills<T extends string>({ label, value, options, onChange }: RangePillsProps<T>) {
  const styles = useStyles();
  return (
    <View role="group" aria-label={label} style={styles.row}>
      {options.map(({ value: own, label, icon, fullLabel }) => {
        const on = own === value;
        return (
          <Press hover="none" key={own} role="button" aria-label={fullLabel} {...chosen(on)} onPress={() => onChange(own)} style={styles.touch}>
            {(hovered) => (
              <View style={[styles.pill, hovered && styles.hover, on && styles.on]}>
                {icon ? (
                  <Icon name={icon} color={on ? 'onInk' : 'inkMuted'} />
                ) : (
                  <Text type="small" strong color={on ? 'onInk' : 'inkMuted'} numberOfLines={1}>
                    {label}
                  </Text>
                )}
              </View>
            )}
          </Press>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  row: { flexDirection: 'row' },
  // The pill is smaller than what can be tapped. On the phone they share the whole line.
  touch: { height: size.touch, paddingVertical: space[4], ...(wide ? { minWidth: 56 } : { flex: 1 }) },
  pill: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: wide ? space[14] : 0, borderRadius: radius.pill },
  hover: { backgroundColor: colors.field },
  on: { backgroundColor: colors.ink },
}));
