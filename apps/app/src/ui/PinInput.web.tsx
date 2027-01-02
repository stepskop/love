import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { TextInput, View } from 'react-native';

import { Icon } from './Icon';
import { typedOf, type PinInputProps } from './PinInput.shared';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

/** Four tiles that fill from the keyboard. */
export function PinInput({ label, value, length, onChange, message, wrong = false, disabled = false, other }: PinInputProps) {
  const styles = useStyles();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  // Together with drawing it, so that no digit gets lost when one PIN follows another.
  useLayoutEffect(() => {
    if (disabled) return;
    const focus = () => field.current?.focus();
    focus();
    // After something else was pressed, typing still goes here.
    const onKey = ({ key, ctrlKey, metaKey, altKey }: KeyboardEvent) => {
      if ((/^\d$/.test(key) || key === 'Backspace') && !ctrlKey && !metaKey && !altKey && !(document.activeElement instanceof HTMLInputElement)) focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [disabled]);
  return (
    <View style={styles.all}>
      <View>
        <View aria-hidden style={[styles.tiles, disabled && styles.off]}>
          {Array.from({ length }, (_, i) => (
            <View key={i} testID="tile" style={[styles.tile, wrong ? styles.wrong : i === value.length && !disabled && styles.next]}>
              {i < value.length && <View style={styles.dot} />}
            </View>
          ))}
        </View>
        {/* Over the tiles and unseen, so that the browser takes care of the keys. */}
        <TextInput
          ref={field}
          aria-label={label}
          aria-description={typedOf({ value, length })}
          aria-invalid={wrong}
          secureTextEntry
          inputMode="numeric"
          autoComplete="off"
          caretHidden
          editable={!disabled}
          value={value}
          onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
          style={styles.field}
        />
      </View>
      <Text type="small" strong role={wrong ? 'alert' : 'status'} color={wrong ? 'loss' : 'ink'} style={styles.message}>
        {message ?? ''}
      </Text>
      {other && (
        <Press hover="shade" role="button" aria-label={other.label} onPress={other.onPress} style={styles.other}>
          <Icon name={other.icon} larger={28 / 24} />
        </Press>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  all: { alignItems: 'center', gap: 10 },
  tiles: { flexDirection: 'row', gap: space[14] },
  tile: { width: 72, height: 84, borderRadius: radius.card, borderWidth: 3, borderColor: 'transparent', backgroundColor: colors.buttonQuiet, alignItems: 'center', justifyContent: 'center' },
  next: { borderColor: colors.accent },
  wrong: { borderColor: colors.loss },
  off: { opacity: 0.5 },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.ink },
  field: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'auto' },
  message: { minHeight: 22, textAlign: 'center' },
  other: { width: size.control, height: size.control, borderRadius: size.control / 2, backgroundColor: colors.buttonQuiet, alignItems: 'center', justifyContent: 'center' },
}));
