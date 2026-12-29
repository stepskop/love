import { useId, useState } from 'react';

import { FADE_MS } from './between';
import { shades } from './colors';
import type { DateFieldProps } from './DateField.shared';
import { Labelled } from './Labelled';
import { textStyle } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

/** One day. The browser shows it the way the computer writes dates, and it can be typed too. */
export function DateField({ label, hint, error, hideLabel = false, value, onChange, min, disabled = false }: DateFieldProps) {
  const id = useId();
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const { colors } = theme;
  const { fontFamily, fontSize } = textStyle('bodyStrong', theme);
  return (
    <Labelled id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <input
        type="date"
        aria-label={label}
        aria-describedby={(error ?? hint) === undefined ? undefined : `${id}-hint`}
        aria-invalid={error !== undefined}
        value={value}
        min={min}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onClick={({ currentTarget }) => {
          try {
            // Otherwise only the small icon opens the calendar.
            currentTarget.showPicker();
          } catch {
            // This browser opens it by itself, or not at all. The date can still be typed.
          }
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerEnter={({ pointerType }) => setHovered(pointerType === 'mouse')}
        onPointerLeave={() => setHovered(false)}
        style={{
          ...(styles.field as object),
          border: 0,
          outline: focused ? `2px solid ${colors.accent}` : error === undefined ? 'none' : `1px solid ${colors.loss}`,
          outlineOffset: -1,
          appearance: 'none',
          fontFamily,
          fontSize,
          opacity: disabled ? 0.6 : 1,
          textAlign: 'left',
          cursor: disabled ? 'default' : 'pointer',
          transition: `box-shadow ${FADE_MS}ms`,
          boxShadow: hovered && !disabled ? `inset 0 0 0 999px ${shades(colors).quiet}` : 'none',
        }}
      />
    </Labelled>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // For an `input`, so nothing that only React Native knows, such as paddingHorizontal.
  field: {
    boxSizing: 'border-box',
    width: '100%',
    minWidth: 0,
    height: size.control,
    paddingTop: 0,
    paddingBottom: 0,
    paddingLeft: space[14],
    paddingRight: space[14],
    borderRadius: radius.field,
    backgroundColor: colors.field,
    color: colors.ink,
  },
}));
