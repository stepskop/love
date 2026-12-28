import { formatMoney, type TaxYear } from '@love/core';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Amount, Badge, makeStyles, Press, radius, space, Text } from '../../ui';
import { whole } from '../items/items';

/** What the year is like while nothing is taxed. */
export function NoTaxesCard({ year, result }: { year: number; result: TaxYear }) {
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.picked]}>
      <Top name="No taxes" about="The default">
        <Badge>In use</Badge>
      </Top>
      <View>
        <Text color="inkMuted">Taxes for {year}</Text>
        <Amount type="amount" money={whole(result.taxes)} />
      </View>
      <Text type="bodyStrong">You keep {formatMoney(whole(result.keptPerMonth))} a month</Text>
    </View>
  );
}

/** Beside "No taxes", before anything is set up. */
export function SetUpCard({ onPress }: { onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="edge" role="button" onPress={onPress} style={styles.card}>
      <Top name="Set up taxes" about="Freelancer, or paid before tax" link />
      <Text color="inkSoft">See what you will owe, when to pay it, and how close you are to your yearly income limit.</Text>
      <Text type="bodyStrong">Czech presets, or your own rules</Text>
    </Press>
  );
}

function Top({ name, about, link = false, children }: { name: string; about: string; link?: boolean; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View>
      <View style={styles.row}>
        <Text type="subheading" role="none" color={link ? 'accentText' : 'ink'}>
          {name}
        </Text>
        {children}
      </View>
      <Text type="small" color="inkMuted">
        {about}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  card: {
    ...(wide && { flexGrow: 1, flexShrink: 1, flexBasis: 250 }),
    gap: wide ? space[12] : space[8],
    padding: wide ? space[20] : space[14],
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  picked: { borderColor: colors.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[12] },
}));
