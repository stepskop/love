import { useId, useState } from 'react';
import { Platform, TextInput, View, type TextInputProps } from 'react-native';

import { chosen } from './choice';
import { Icon } from './Icon';
import { Labelled, type LabelledProps } from './Labelled';
import { Press } from './Press';
import { textStyle } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

export interface FieldProps extends LabelledProps {
  value: string;
  onChangeText(value: string): void;
  /** `amount` opens the number keyboard, `signed` one that also has a minus, `formula` uses the formula font, `key` is for what is pasted from another service. Put the unit in the label: "Goal, €". */
  kind?: 'text' | 'amount' | 'signed' | 'formula' | 'email' | 'url' | 'password' | 'key';
  /** Numbers are aligned right in lists and left in forms. */
  align?: 'left' | 'right';
  placeholder?: string;
  disabled?: boolean;
  /** On something that has the color of the page, where the usual one can't be seen. */
  onPage?: boolean;
  autoFocus?: boolean;
  /** What a password manager can fill in or save. */
  autoComplete?: 'email' | 'current-password' | 'new-password' | 'off';
  /** Puts − and + at the start, for an amount that is more or less than something. A typed sign changes it too. `value` comes without the sign. */
  sign?: { minus: boolean; onChange(minus: boolean, value: string): void; /** For screen readers, such as "Minus, you spent more". */ labels: { minus: string; plus: string } };
  onSubmit?(): void;
  /** Another field was chosen. */
  onLeave?(): void;
}

const NO_CORRECTIONS: TextInputProps = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false };
const KIND: Record<NonNullable<FieldProps['kind']>, TextInputProps> = {
  text: {},
  amount: { ...NO_CORRECTIONS, inputMode: 'decimal' },
  // The decimal keyboard of the iPhone has no minus, neither in the app nor in Safari.
  signed: { ...NO_CORRECTIONS, ...Platform.select<TextInputProps>({ ios: { keyboardType: 'numbers-and-punctuation' }, android: { keyboardType: 'numeric' } }) },
  // Without this the phone turns "base" into "Base", which is another name.
  formula: NO_CORRECTIONS,
  email: { ...NO_CORRECTIONS, inputMode: 'email' },
  url: { ...NO_CORRECTIONS, inputMode: 'url' },
  key: NO_CORRECTIONS,
  password: { ...NO_CORRECTIONS, secureTextEntry: true },
};

export function Field(props: FieldProps) {
  const { label, hint, error, hideLabel, value, onChangeText, kind = 'text', align = 'left', placeholder, disabled = false, onPage = false, autoFocus, autoComplete, sign, onSubmit, onLeave } = props;
  const id = useId();
  const theme = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const wrong = error !== undefined;
  const type = (text: string) => {
    const typed = sign && /^\s*([-−+])/.exec(text);
    if (typed) sign.onChange(typed[1] !== '+', text.slice(typed[0].length));
    else onChangeText(text);
  };
  const input = (
    <TextInput
      {...KIND[kind]}
      {...forScreenReaders(id, props)}
      value={value}
      onChangeText={type}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        onLeave?.();
      }}
      onSubmitEditing={onSubmit}
      editable={!disabled}
      autoFocus={autoFocus}
      autoComplete={autoComplete}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.inkMuted}
      keyboardAppearance={theme.mode}
      style={[
        styles.field,
        textStyle(kind === 'formula' ? 'formula' : 'bodyStrong', theme),
        // Android and iOS place a single line badly when it has a line height.
        { lineHeight: undefined, textAlign: align },
        onPage && styles.onPage,
        wrong && styles.wrong,
        focused && styles.focused,
        disabled && styles.disabled,
        sign && styles.signed,
      ]}
    />
  );
  return (
    <Labelled id={id} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      {sign ? (
        <View>
          {input}
          <View role="group" aria-label="Sign" style={styles.signs}>
            {([true, false] as const).map((minus) => {
              const on = sign.minus === minus;
              return (
                <Press
                  hover={on ? 'none' : 'shade'}
                  key={String(minus)}
                  role="button"
                  aria-label={minus ? sign.labels.minus : sign.labels.plus}
                  {...chosen(on)}
                  disabled={disabled}
                  onPress={() => sign.onChange(minus, value)}
                  style={[styles.sign, on && styles.chosen]}
                >
                  <Icon name={minus ? 'minus' : 'plus'} color={on ? 'onInk' : 'ink'} />
                </Press>
              );
            })}
          </View>
        </View>
      ) : (
        input
      )}
    </Labelled>
  );
}

/** The browser connects a field with its label and hint by id. Phones need the text itself. */
function forScreenReaders(id: string, { label, hint, error, hideLabel }: LabelledProps) {
  const described = error ?? hint;
  return {
    'aria-label': label,
    ...(!hideLabel && { 'aria-labelledby': `${id}-label` }),
    ...(described !== undefined && { 'aria-describedby': `${id}-hint`, accessibilityHint: described }),
    ...(error !== undefined && { 'aria-invalid': true }),
  };
}

const EDGE = 2;
const useStyles = makeStyles(({ colors }) => ({
  field: {
    width: '100%',
    minHeight: size.control,
    paddingHorizontal: space[14] - EDGE,
    paddingVertical: 0,
    borderRadius: radius.field,
    // Always there, so that the text doesn't move when the field is chosen.
    borderWidth: EDGE,
    borderColor: colors.field,
    backgroundColor: colors.field,
    color: colors.ink,
    // The browser's own outline ignores a width of 0 until it has a style.
    outlineWidth: 0,
    outlineStyle: 'solid',
  },
  onPage: { backgroundColor: colors.card, borderColor: colors.card },
  wrong: { borderWidth: 1, paddingHorizontal: space[14] - 1, borderColor: colors.loss },
  focused: { borderWidth: EDGE, paddingHorizontal: space[14] - EDGE, borderColor: colors.accent },
  disabled: { opacity: 0.6 },
  signed: { paddingLeft: 2 * size.touch + space[14] },
  signs: { position: 'absolute', left: EDGE, top: EDGE, bottom: EDGE, flexDirection: 'row' },
  sign: { width: size.touch, height: '100%', borderRadius: radius.field - EDGE, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: colors.ink },
}));
