import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeStyles, useTheme } from './theme';
import { radius } from './tokens';

const WIDTH = 8;
const HEIGHT = 36;
const GAP = 6;
const stripes = Array.from({ length: Math.ceil((WIDTH + HEIGHT) / GAP) }, (_, i) => `M0 ${(i + 1) * GAP} L${WIDTH} ${(i + 1) * GAP - WIDTH}`).join(' ');

/** Beside an item of income, in the color it has in the chart. Striped when it is only on the invoice. */
export function IncomeMark({ reachesBank }: { reachesBank: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (reachesBank) return <View style={[styles.mark, styles.full]} />;
  return (
    <View style={[styles.mark, styles.striped]}>
      <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden>
        <Path d={stripes} stroke={colors.chartStripe} strokeWidth={2} />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  mark: { width: WIDTH, height: HEIGHT, borderRadius: radius.bar, overflow: 'hidden' },
  full: { backgroundColor: colors.chartIncome },
  striped: { backgroundColor: colors.buttonQuiet },
}));
