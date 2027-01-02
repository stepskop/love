import { Platform, View, type PressableProps } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { shades } from './colors';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

export interface CheckboxProps {
  /** What is true when it is on: "Reaches my bank account". */
  label: string;
  /** A sentence of explanation. Shows the checkbox in a quiet panel. */
  explanation?: string;
  /** A second line, such as an amount and a month. */
  detail?: string;
  /** `mixed` is a part of what is under it, and has a dash. Pressing it turns all of it on. */
  checked: boolean | 'mixed';
  /** Only the box. The label is for screen readers, and the line beside it says the same. */
  hideLabel?: boolean;
  onChange(checked: boolean): void;
  disabled?: boolean;
}

export function Checkbox({ label, explanation, detail, checked, hideLabel = false, onChange, disabled = false }: CheckboxProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const toggle = () => onChange(checked !== true);
  // A browser presses only buttons with the space bar by itself.
  const pressWithSpace: PressableProps['onKeyDown'] = (event) => {
    if (event.nativeEvent.key !== ' ' || disabled) return;
    event.preventDefault(); // The page would scroll.
    toggle();
  };
  return (
    <Press
      hover={explanation === undefined ? 'none' : 'shade'}
      role="checkbox"
      aria-checked={checked}
      aria-label={detail === undefined ? label : `${label}, ${detail}`}
      accessibilityHint={explanation ?? detail}
      disabled={disabled}
      onPress={toggle}
      onKeyDown={Platform.OS === 'web' ? pressWithSpace : undefined}
      style={[styles.line, hideLabel && styles.alone, explanation !== undefined && styles.panel, disabled && styles.disabled]}
    >
      {(hovered) => (
        <>
          <View style={[styles.box, checked && styles.checked, hovered && (checked ? styles.checkedHover : styles.hover)]}>
            {checked && (
              <Svg width={16} height={16} viewBox="0 0 16 16" aria-hidden>
                <Path d={checked === 'mixed' ? 'M4 8 H12' : 'M3 8.5 L6.5 12 L13 4.5'} fill="none" stroke={colors.onAccent} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          </View>
          {!hideLabel && (
            <View style={styles.words}>
              <Text type={explanation === undefined && detail === undefined ? 'body' : 'bodyStrong'}>{label}</Text>
              {(explanation ?? detail) !== undefined && (
                <Text type="small" color="inkSoft">
                  {explanation ?? detail}
                </Text>
              )}
            </View>
          )}
        </>
      )}
    </Press>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: { flexDirection: 'row', alignItems: 'center', gap: space[14], minHeight: size.touch },
  alone: { width: size.touch, justifyContent: 'center' },
  panel: { padding: space[16], borderRadius: radius.row, backgroundColor: colors.page },
  box: { width: 24, height: 24, borderRadius: radius.bar, borderWidth: 2, borderColor: colors.controlEdge, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  checked: { borderColor: colors.accent, backgroundColor: colors.accent },
  hover: { borderColor: colors.ink },
  checkedHover: { boxShadow: `inset 0 0 0 999px ${shades(colors).accent}` },
  words: { flexShrink: 1 },
  disabled: { opacity: 0.6 },
}));
