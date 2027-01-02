import type { ReactNode } from 'react';
import { View } from 'react-native';

import { fontFamily } from './fonts';
import { Icon } from './Icon';
import { typedOf, type PinInputProps } from './PinInput.shared';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';

/** Dots, and a key for each digit. The keyboard of the phone would hide half of the screen and remember what was typed. */
export function PinInput({ label, value, length, onChange, message, wrong = false, disabled = false, blurred = false, other }: PinInputProps) {
  const styles = useStyles();
  const { mode } = useTheme();
  const press = (digit: string) => value.length < length && onChange(value + digit);
  const key = (name: string, onPress: () => void, children: ReactNode, plain = false) => (
    <Press key={name} hover="shade" role="button" aria-label={name} disabled={disabled} onPress={onPress} style={[styles.key, !plain && styles.digit, !plain && blurred && mode === 'light' && styles.white, disabled && styles.off]}>
      {children}
    </Press>
  );
  const digit = (name: string) =>
    key(
      name,
      () => press(name),
      <Text type="amount" style={styles.number} maxFontSizeMultiplier={1.3}>
        {name}
      </Text>,
    );
  return (
    <View style={styles.all}>
      <View style={styles.top}>
        <View role="img" aria-label={`${label}, ${typedOf({ value, length })}`} style={styles.dots}>
          {Array.from({ length }, (_, i) => (
            <View key={i} style={[styles.dot, i < value.length && styles.typed, wrong && styles.wrong]} />
          ))}
        </View>
        <Text type="bodyStrong" role={wrong ? 'alert' : 'status'} aria-live="polite" color={wrong ? 'loss' : 'ink'} style={styles.message}>
          {message ?? ''}
        </Text>
      </View>
      <View style={styles.keys}>
        {[...'123456789'].map(digit)}
        {other ? key(other.label, other.onPress, <Icon name={other.icon} larger={32 / 24} />, true) : <View style={styles.key} />}
        {digit('0')}
        {key('Delete', () => onChange(value.slice(0, -1)), <Icon name="delete" larger={28 / 24} />, true)}
      </View>
    </View>
  );
}

const KEY = 76;
const useStyles = makeStyles(({ colors }) => ({
  all: { alignItems: 'center', gap: 14 },
  top: { alignItems: 'center', gap: 14 },
  dots: { flexDirection: 'row', gap: 18 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: colors.ink },
  typed: { backgroundColor: colors.ink },
  wrong: { borderColor: colors.loss },
  message: { minHeight: 24, textAlign: 'center' },
  keys: { width: 3 * KEY + 2 * 24 + 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, columnGap: 24 },
  key: { width: KEY, height: KEY, borderRadius: KEY / 2, alignItems: 'center', justifyContent: 'center' },
  digit: { backgroundColor: colors.buttonQuiet },
  white: { backgroundColor: colors.card },
  off: { opacity: 0.5 },
  number: { fontFamily: fontFamily[600] },
}));
