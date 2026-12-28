import { View } from 'react-native';

import { chosen } from './choice';
import { accentNames, colorsFor, type Accent } from './colors';
import { fontFamily } from './fonts';
import { Press } from './Press';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { size } from './tokens';

/** Chooses the accent. */
export function ColorPicker({ value, onChange }: { value: Accent; onChange(accent: Accent): void }) {
  const styles = useStyles();
  const { mode } = useTheme();
  return (
    <View role="group" aria-label="Color" style={styles.grid}>
      {accentNames.map((accent) => {
        const on = accent === value;
        return (
          <Press hover="none" key={accent} role="button" {...chosen(on)} onPress={() => onChange(accent)} style={styles.color}>
            {(hovered) => (
              <>
                <View style={[styles.ring, hovered && styles.hover, on && styles.on]}>
                  <View style={[styles.dot, { backgroundColor: colorsFor(mode, accent).accent }]} />
                </View>
                <Text type="small" style={on && { fontFamily: fontFamily[600] }}>
                  {accent[0]!.toUpperCase() + accent.slice(1)}
                </Text>
              </>
            )}
          </Press>
        );
      })}
    </View>
  );
}

const DOT = 34;
const useStyles = makeStyles(({ colors, wide }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, maxWidth: 560 },
  color: { width: wide ? `${100 / 6}%` : '25%', paddingVertical: 4, alignItems: 'center', gap: 6 },
  ring: { width: size.touch, height: size.touch, borderRadius: size.touch / 2, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  hover: { borderColor: colors.controlEdge },
  on: { borderColor: colors.ink },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
}));
