import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useId } from 'react';
import { Platform, Pressable, View } from 'react-native';

import type { DateFieldProps } from './DateField.shared';
import { fromDate, toDate } from './dates';
import { Icon } from './Icon';
import { Labelled } from './Labelled';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

/** One day. Opens the phone's own calendar. */
export function DateField({ label, hint, error, hideLabel, value, onChange, min, start, disabled = false }: DateFieldProps) {
  const id = useId();
  const styles = useStyles();
  const { mode, colors } = useTheme();
  const shown = value ? toDate(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Pick a date';
  const picker = { value: toDate(value || start), mode: 'date', minimumDate: toDate(min), onValueChange: (_: unknown, date: Date) => onChange(fromDate(date)) } as const;
  const box = [styles.field, error !== undefined && styles.wrong, disabled && styles.disabled];
  return (
    <Labelled id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      {Platform.OS === 'ios' && value ? (
        // The iPhone opens its calendar only from its own control, which shows the date itself.
        <View style={box}>
          <DateTimePicker {...picker} display="compact" themeVariant={mode} accentColor={colors.accent} disabled={disabled} aria-label={label} accessibilityHint={error ?? hint} style={styles.compact} />
        </View>
      ) : (
        <Pressable
          role="button"
          aria-label={`${label}, ${shown}`}
          accessibilityHint={error ?? hint}
          disabled={disabled}
          onPress={() => (Platform.OS === 'android' ? DateTimePickerAndroid.open(picker) : onChange(start))}
          style={box}
        >
          <Text type="bodyStrong" color={value ? 'ink' : 'inkMuted'} numberOfLines={1} style={styles.value}>
            {shown}
          </Text>
          <Icon name="calendar" color="inkMuted" />
        </Pressable>
      )}
    </Labelled>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  field: { minHeight: size.control, paddingHorizontal: space[14], borderRadius: radius.field, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  wrong: { borderWidth: 1, paddingHorizontal: space[14] - 1, borderColor: colors.loss },
  value: { flex: 1 },
  // The control has its own space around the date.
  compact: { marginLeft: -space[8] },
  disabled: { opacity: 0.6 },
}));
