import { formatMoney, taxPresets, TAX_TEMPLATES_YEAR } from '@love/core';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Amount, Badge, makeStyles, radius, space, Text, useTheme } from '../../ui';
import { CURRENCY, whole } from '../items/items';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { setupOf, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';

/** To look through what comes with Love, apart from the user's own setups. */
export function PresetsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  const { data, error, year } = useTaxes();
  if (!data) {
    return (
      <Page title="How are you taxed?">
        <Text role="status">{error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  const back = data.setups.length > 0 ? ({ label: 'Tax setups', to: '/taxes/setups' } as const) : ({ label: 'Taxes', to: '/taxes' } as const);
  const presets = taxPresets.map((preset) => ({ preset, ...yearWith(setupOf(preset), data, year) }));
  const income = presets[0]?.result?.income ?? 0;
  return (
    <Page
      title="How are you taxed?"
      intro={income > 0 ? `The numbers use your income of ${formatMoney({ minor: income, currency: CURRENCY })} in ${year}.` : undefined}
      above={<BackLink label={back.label} onPress={() => router.dismissTo(back.to)} />}
    >
      <View style={styles.group}>
        <View style={styles.words}>
          <Text type="heading">Presets for the Czech Republic</Text>
          <Text color="inkMuted">Numbers for {TAX_TEMPLATES_YEAR}, with an explanation and a source for each. You can change all of them later.</Text>
        </View>
        {presets.map(({ preset: { id, template, short }, result, problem }) => (
          <Pressable key={id} role="button" onPress={() => router.push(`/taxes/presets/${id}`)} style={styles.row}>
            <View style={styles.words}>
              <View style={styles.name}>
                <Text type="subheading" role="none">{template.name}</Text>
                {data.setups.some(({ name }) => name === template.name) && <Badge quiet>In your setups</Badge>}
              </View>
              <Text color="inkSoft">{short}</Text>
            </View>
            {result && income > 0 && (
              <View style={styles.numbers}>
                <Amount type="subheading" money={whole(result.taxes)} />
                <Text type="small" color="inkMuted">
                  {(result.shareOfIncome * 100).toFixed(1)}% of income
                </Text>
              </View>
            )}
            {problem !== undefined && <Text color="loss">{problem}</Text>}
          </Pressable>
        ))}
      </View>
      <View style={styles.group}>
        <Text type="heading">Another country, or your own rules</Text>
        <Pressable
          role="button"
          onPress={() => (wide ? router.dismissTo('/taxes/setups?open=new-empty') : router.push('/taxes/setups/new-empty'))}
          style={styles.row}
        >
          <View style={styles.words}>
            <Text type="subheading" role="none">Your own setup</Text>
            <Text color="inkSoft">Start from nothing, and add fixed amounts or formulas.</Text>
          </View>
        </Pressable>
      </View>
    </Page>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  group: { gap: space[16], marginTop: space[12] },
  row: {
    flexDirection: wide ? 'row' : 'column',
    alignItems: wide ? 'center' : 'stretch',
    gap: wide ? space[28] : space[12],
    paddingVertical: space[20],
    paddingHorizontal: wide ? space[28] : space[16],
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: space[4] },
  name: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[12] },
  numbers: { alignItems: wide ? 'flex-end' : 'flex-start' },
}));
