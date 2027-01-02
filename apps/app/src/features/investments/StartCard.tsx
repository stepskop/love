import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card, makeStyles, radius, space, SplitBar, Text, useTheme, type ColorName } from '../../ui';
import { GrowthCurves } from './GrowthChart';

interface StartCardProps {
  title: string;
  about: string;
  /** What it will look like. It has no numbers, so nobody takes it for their own. */
  picture: ReactNode;
  /** Without a card beside it. On a wide screen the picture is then left of the words. */
  alone: boolean;
  /** The button, as wide as the card, or why there is none. */
  children: ReactNode;
}

/** Something in Investments that isn't set up yet. */
export function StartCard({ title, about, picture, alone, children }: StartCardProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const across = wide && alone;
  return (
    <Card tall={wide && !alone}>
      <View style={[styles.parts, across ? styles.across : styles.under]}>
        <View aria-hidden style={[styles.picture, across && styles.half]}>
          {picture}
        </View>
        <View style={[styles.parts, across ? styles.half : styles.under]}>
          <View style={[styles.words, !across && styles.under]}>
            <Text type="heading" aria-level={2}>
              {title}
            </Text>
            <Text color="inkSoft">{about}</Text>
          </View>
          {children}
        </View>
      </View>
    </Card>
  );
}

const MONTHS = 24;
/** As the chart of a real plan: what is paid in, and how it could grow. */
const EXAMPLE = Array.from({ length: MONTHS + 1 }, (_, month) => {
  const grown = (rate: number) => 14 * (1 + rate) ** month + ((1 + rate) ** month - 1) / rate;
  return { value: grown(0.055), low: grown(0.036), high: grown(0.066), paid: 14 + month };
});

export function PlanPicture() {
  return <GrowthCurves points={EXAMPLE} height={PICTURE} />;
}

const PARTS: { name: string; color: ColorName; share: number; words: number; amount: number }[] = [
  { name: '1', color: 'accent', share: 55, words: 38, amount: 16 },
  { name: '2', color: 'chartSecond', share: 22, words: 30, amount: 13 },
  { name: '3', color: 'chartThird', share: 14, words: 22, amount: 10 },
  { name: '4', color: 'buttonQuiet', share: 9, words: 0, amount: 0 },
];

export function PortfolioPicture() {
  const styles = useStyles();
  const { wide, colors } = useTheme();
  return (
    <View style={styles.portfolio}>
      <SplitBar parts={PARTS} />
      {PARTS.slice(0, wide ? 3 : 2).map(({ name, color, words, amount }) => (
        <View key={name} style={styles.line}>
          <View style={[styles.mark, { backgroundColor: colors[color] }]} />
          <View style={[styles.text, { width: `${words}%` }]} />
          <View style={styles.between} />
          <View style={[styles.text, { width: `${amount}%` }]} />
        </View>
      ))}
    </View>
  );
}

const PICTURE = { wide: 170, narrow: 96 };

const useStyles = makeStyles(({ colors, wide }) => ({
  parts: { gap: wide ? space[20] : space[16] },
  across: { flexDirection: 'row', alignItems: 'center', gap: space[56] },
  // In two cards of the same height, the buttons are beside each other.
  under: { flexGrow: 1 },
  half: { flex: 1 },
  picture: { height: wide ? PICTURE.wide : PICTURE.narrow, justifyContent: 'center' },
  words: { gap: space[4] },
  portfolio: { gap: wide ? space[20] : space[14] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  mark: { width: space[14], height: space[14], borderRadius: radius.bar / 2 },
  text: { height: space[8], borderRadius: radius.bar, backgroundColor: colors.buttonQuiet },
  between: { flex: 1 },
}));
