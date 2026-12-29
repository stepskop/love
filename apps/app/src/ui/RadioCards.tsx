import { Platform, View, type PressableProps } from 'react-native';

import { Press } from './Press';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

export interface RadioCardsProps<T extends string> {
  /** For screen readers: "What to do with the data". */
  label: string;
  value: T;
  options: readonly { value: T; name: string; detail: string }[];
  onChange(value: T): void;
  /** In a dialog, where a card has the same color as what is behind it. */
  edged?: boolean;
}

/** A decision where each choice needs a sentence. Exactly one is on, and a button under them goes on. */
export function RadioCards<T extends string>({ label, value, options, onChange, edged = false }: RadioCardsProps<T>) {
  const styles = useStyles();
  // A browser presses only buttons with the space bar by itself.
  const pressWithSpace = (pick: () => void): PressableProps['onKeyDown'] => (event) => {
    if (event.nativeEvent.key !== ' ') return;
    event.preventDefault(); // The page would scroll.
    pick();
  };
  return (
    <View role="radiogroup" aria-label={label} style={styles.cards}>
      {options.map((option) => {
        const on = option.value === value;
        const pick = () => onChange(option.value);
        return (
          <Press
            key={option.value}
            hover={on ? 'none' : 'edge'}
            role="radio"
            aria-checked={on}
            aria-label={option.name}
            accessibilityHint={option.detail}
            onPress={pick}
            onKeyDown={Platform.OS === 'web' ? pressWithSpace(pick) : undefined}
            style={[styles.card, edged && styles.edged, on && styles.on]}
          >
            <View style={[styles.circle, on && styles.circleOn]}>{on && <View style={styles.dot} />}</View>
            <View style={styles.words}>
              <Text type="bodyStrong">{option.name}</Text>
              <Text type="small" color="inkMuted">
                {option.detail}
              </Text>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  cards: { gap: space[12] },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[14],
    minHeight: size.touch,
    padding: space[16],
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  edged: { borderColor: colors.line },
  on: { borderColor: colors.accent },
  circle: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.controlEdge, alignItems: 'center', justifyContent: 'center' },
  circleOn: { borderColor: colors.accent },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
  words: { flex: 1 },
}));
