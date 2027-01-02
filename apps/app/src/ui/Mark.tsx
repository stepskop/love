import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeStyles, useTheme } from './theme';
import { radius } from './tokens';

const WIDTH = 8;
const HEIGHT = 36;
const GAP = 6;

/** For money that is only on the invoice. What is around it cuts it to its shape and has the color behind it. */
export function Stripes({ width, height }: { width: number; height: number }) {
  const { colors } = useTheme();
  const lines = Array.from({ length: Math.ceil((width + height) / GAP) }, (_, i) => `M0 ${(i + 1) * GAP} L${width} ${(i + 1) * GAP - width}`);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', top: 0, left: 0 }} aria-hidden>
      <Path d={lines.join(' ')} stroke={colors.chartStripe} strokeWidth={2} />
    </Svg>
  );
}

/** Beside an item of income, in the color it has in the chart. Striped when it is only on the invoice. */
export function IncomeMark({ reachesBank, once = false }: { reachesBank: boolean; once?: boolean }) {
  const styles = useStyles();
  if (reachesBank) return <View style={[styles.mark, once ? styles.once : styles.full]} />;
  return (
    <View style={[styles.mark, styles.striped]}>
      <Stripes width={WIDTH} height={HEIGHT} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  mark: { width: WIDTH, height: HEIGHT, borderRadius: radius.bar, overflow: 'hidden' },
  full: { backgroundColor: colors.chartIncome },
  once: { backgroundColor: colors.chartIncomeOnce },
  striped: { backgroundColor: colors.buttonQuiet },
}));
