import { View } from 'react-native';

import { makeStyles, Press, radius, size, space, Text } from '../../ui';
import { shortNames } from './items';

/** Any months of the year, as numbers from 1 to 12. */
export function MonthsOfYear({ value, onChange, error }: { value: number[]; onChange(value: number[]): void; error?: string }) {
  const styles = useStyles();
  return (
    <View role="group" aria-label="Months" style={styles.group}>
      <Text color="inkMuted">Months</Text>
      <View style={styles.months}>
        {shortNames.map((name, i) => {
          const month = i + 1;
          const on = value.includes(month);
          return (
            <Press
              hover={on ? 'none' : 'shade'}
              key={name}
              role="checkbox"
              aria-checked={on}
              aria-label={name}
              onPress={() => onChange(on ? value.filter((one) => one !== month) : [...value, month])}
              style={[styles.month, on && styles.on]}
            >
              <Text type="bodyStrong" color={on ? 'onInk' : 'ink'}>
                {name}
              </Text>
            </Press>
          );
        })}
      </View>
      {error !== undefined && (
        <Text type="small" role="alert" color="loss">
          {error}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  group: { gap: 6 },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  // Twelve in a row on a wide screen, six on the phone, as in the preview.
  month: { flexGrow: 1, flexBasis: wide ? '7%' : '15%', minHeight: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.chip, backgroundColor: colors.field },
  on: { backgroundColor: colors.ink },
}));
