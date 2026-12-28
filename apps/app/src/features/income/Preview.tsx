import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { makeStyles, radius, space, Text } from '../../ui';
import { CURRENCY, inThousands, monthsOf, shortName } from './income';

/** In which months of the year, and how much. */
export function Preview({ title, year, amounts }: { title: string; year: number; amounts: number[] }) {
  const styles = useStyles();
  const total = amounts.reduce((sum, minor) => sum + minor, 0);
  return (
    <View style={styles.preview}>
      <Text type="subheading">
        {title}, {formatMoney({ minor: total, currency: CURRENCY })}
      </Text>
      <View style={styles.months}>
        {monthsOf(year).map((month, i) => {
          const minor = amounts[i] ?? 0;
          return (
            <View key={month} style={[styles.month, minor !== 0 && styles.paid]}>
              <Text type="small" color={minor === 0 ? 'inkMuted' : 'ink'}>
                {shortName(month)}
              </Text>
              <Text type="bodyStrong" color={minor === 0 ? 'inkMuted' : 'ink'} numberOfLines={1} adjustsFontSizeToFit>
                {minor === 0 ? '–' : inThousands(minor)}
              </Text>
            </View>
          );
        })}
      </View>
      <Text type="small" color="inkMuted">
        In thousands of Kč
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  preview: { gap: space[8] },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  // Twelve in a row on a wide screen, six on the phone.
  month: { flexGrow: 1, flexBasis: wide ? '7%' : '15%', alignItems: 'center', paddingVertical: space[8], borderRadius: radius.chip, backgroundColor: colors.page },
  paid: { backgroundColor: colors.accentTint },
}));
