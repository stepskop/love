import { useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';
import { Labelled } from './Labelled';
import type { SelectProps } from './Select.shared';
import { textStyle } from './Text';
import { useTheme } from './theme';
import { radius, size, space } from './tokens';

/** For five or more options, or a list that can grow. This is the browser's own list. */
export function Select<T extends string>({ label, hint, error, value, options, onChange, disabled = false }: SelectProps<T>) {
  const id = useId();
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { colors } = theme;
  const { fontFamily, fontSize } = textStyle('bodyStrong', theme);
  const edge = focused ? `2px solid ${colors.accent}` : error === undefined ? 'none' : `1px solid ${colors.loss}`;
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      <View style={disabled && { opacity: 0.6 }}>
        <select
          aria-labelledby={`${id}-label`}
          aria-describedby={(error ?? hint) === undefined ? undefined : `${id}-hint`}
          aria-invalid={error !== undefined}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as T)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            appearance: 'none',
            width: '100%',
            height: size.control,
            // Room for the arrow on the right.
            padding: `0 34px 0 ${space[14]}px`,
            border: 0,
            borderRadius: radius.field,
            outline: edge,
            outlineOffset: -1,
            backgroundColor: colors.field,
            color: colors.ink,
            fontFamily,
            fontSize,
            textOverflow: 'ellipsis',
            opacity: 1,
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <View style={styles.arrow}>
          <Icon name="open" color="inkMuted" />
        </View>
      </View>
    </Labelled>
  );
}

const styles = StyleSheet.create({
  arrow: { position: 'absolute', right: space[14], top: 0, bottom: 0, justifyContent: 'center', pointerEvents: 'none' },
});
