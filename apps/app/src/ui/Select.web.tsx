import { useId, useRef, useState } from 'react';
import { View } from 'react-native';

import { FADE_MS } from './between';
import { shades } from './colors';
import { Icon } from './Icon';
import { Labelled } from './Labelled';
import type { SelectProps } from './Select.shared';
import { needsList, opensList, SelectList } from './SelectList';
import { textStyle } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

/** For five or more options, or a list that can grow. The list itself is styled in `theme.tsx`. */
export function Select<T extends string>({ label, hint, error, hideLabel = false, value, options, onChange, disabled = false, children }: SelectProps<T>) {
  const id = useId();
  const labelId = hideLabel ? undefined : `${id}-label`;
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  /** Over something of its own, only the keyboard shows where it is. */
  const [ring, setRing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLSelectElement>(null);
  const { colors } = theme;
  const { fontFamily, fontSize } = textStyle('bodyStrong', theme);
  const edge = focused || open ? `2px solid ${colors.accent}` : error === undefined ? 'none' : `1px solid ${colors.loss}`;
  return (
    <Labelled id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <View style={[disabled && { opacity: 0.6 }, ring && styles.ring]}>
        {children}
        <select
          ref={field}
          aria-label={label}
          aria-labelledby={labelId}
          aria-describedby={(error ?? hint) === undefined ? undefined : `${id}-hint`}
          aria-invalid={error !== undefined}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as T)}
          onMouseDown={(event) => {
            if (event.button !== 0 || !needsList()) return;
            event.preventDefault(); // The browser's own list.
            setOpen(!open);
            if (open) field.current?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => {
            if (!opensList(event) || !needsList()) return;
            event.preventDefault();
            setOpen(true);
          }}
          onFocus={({ target }) => {
            setFocused(true);
            setRing(children !== undefined && target.matches(':focus-visible'));
          }}
          onPointerEnter={({ pointerType }) => setHovered(pointerType === 'mouse')}
          onPointerLeave={() => setHovered(false)}
          onBlur={() => {
            setFocused(false);
            setRing(false);
          }}
          style={{
            ...(styles.field as object),
            border: 0,
            outline: edge,
            outlineOffset: -1,
            fontFamily,
            fontSize,
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            opacity: 1,
            cursor: disabled ? 'default' : 'pointer',
            transition: `box-shadow ${FADE_MS}ms`,
            boxShadow: hovered && !disabled ? `inset 0 0 0 999px ${shades(colors).quiet}` : 'none',
            ...(children !== undefined && { position: 'absolute', inset: 0, height: '100%', opacity: 0 }),
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {children === undefined && (
          <View style={styles.arrow}>
            <Icon name="open" color="inkMuted" />
          </View>
        )}
        {open && (
          <SelectList
            label={label}
            labelledBy={labelId}
            field={field}
            value={value}
            options={options}
            scale={theme.scale}
            font={{ fontFamily, fontSize }}
            onChoose={onChange}
            onClose={(back) => {
              setOpen(false);
              if (back) field.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </View>
    </Labelled>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // For a `select`, so nothing that only React Native knows, such as paddingHorizontal.
  field: {
    width: '100%',
    height: size.control,
    paddingTop: 0,
    paddingBottom: 0,
    paddingLeft: space[14],
    // Room for the arrow.
    paddingRight: 34,
    borderRadius: radius.field,
    backgroundColor: colors.field,
    color: colors.ink,
  },
  ring: { borderRadius: radius.field, outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.accent },
  arrow: { position: 'absolute', right: space[14], top: 0, bottom: 0, justifyContent: 'center', pointerEvents: 'none' },
}));
