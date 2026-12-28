import type { ColorName } from './colors';
import { Press, PressText, type Hover } from './Press';
import { makeStyles } from './theme';
import { radius, size } from './tokens';

type Look = 'main' | 'quiet' | 'outline' | 'text' | 'remove';

export interface ButtonProps {
  /** Names what happens: "Issue in Fakturoid". */
  label: string;
  /** For screen readers, when the label needs its context: "Edit Northwind". It starts with the label. */
  fullLabel?: string;
  onPress(): void;
  /** One `main` in a card. `text` adds a row, `outline` adds a big thing, `remove` deletes. */
  look?: Look;
  /** Fills the width: the last step of a form, and on the phone. */
  wide?: boolean;
  /** Write the reason near the field that needs fixing. */
  disabled?: boolean;
}

const TEXT_COLOR: Record<Look, ColorName> = {
  main: 'onAccent',
  quiet: 'ink',
  outline: 'accentText',
  text: 'accentText',
  remove: 'loss',
};

const HOVER: Record<Look, Hover> = { main: 'accent', quiet: 'shade', outline: 'shade', text: 'none', remove: 'none' };

export function Button({ label, fullLabel, onPress, look = 'quiet', wide = false, disabled = false }: ButtonProps) {
  const styles = useStyles();
  return (
    <Press hover={HOVER[look]} role="button" aria-label={fullLabel} onPress={onPress} disabled={disabled} style={[styles.button, styles[look], wide && styles.wide, disabled && styles.disabled]}>
      {(hovered) => (
        <PressText hovered={hovered && HOVER[look] === 'none'} type="bodyStrong" color={TEXT_COLOR[look]} style={styles.label}>
          {label}
        </PressText>
      )}
    </Press>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    minHeight: size.control,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  main: { backgroundColor: colors.accent },
  quiet: { backgroundColor: colors.buttonQuiet },
  outline: { borderWidth: 2, borderColor: colors.accent, paddingHorizontal: 20 },
  text: { minHeight: size.touch, minWidth: size.touch, paddingHorizontal: 0, alignItems: 'flex-start' },
  remove: { minHeight: size.touch, minWidth: size.touch, paddingHorizontal: 0, alignItems: 'flex-start' },
  wide: { minHeight: size.large, alignSelf: 'stretch' },
  disabled: { opacity: 0.5 },
  label: { textAlign: 'center' },
}));
