import { formatMoney, NO_TAXES, taxPresets, TAX_TEMPLATES_YEAR, type TaxPreset, type TaxYear } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Amount, Badge, makeStyles, Press, radius, space, Text } from '../../ui';
import { CURRENCY, whole } from '../items/items';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import { OWN_RULES, WITHOUT_TAXES } from './PresetPage';
import { periodIn, periodsOf, setupOf, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';

/** All ways to be taxed, with what each means for the user's income. */
export function PresetsPage() {
  const styles = useStyles();
  const { data, error, year, now } = useTaxes();
  if (!data) {
    return (
      <Page title="How are you taxed?">
        <Waiting error={error} />
      </Page>
    );
  }
  const presets = taxPresets.map((preset) => ({ preset, ...yearWith(setupOf(preset), data, year) }));
  const income = presets[0]?.result?.income ?? 0;
  const period = periodIn(periodsOf(data.uses), now > `${year}-01` ? now : `${year}-01`);
  const name = data.setups.find(({ id }) => id === period?.setupId)?.name;
  // A copy of a preset that got another name is the user's own.
  const inUse = period === undefined || period.setupId === NO_TAXES ? WITHOUT_TAXES : (taxPresets.find(({ template }) => template.name === name)?.id ?? OWN_RULES);
  return (
    <Page
      title="How are you taxed?"
      intro={income > 0 ? `The numbers use your income of ${formatMoney({ minor: income, currency: CURRENCY })} in ${year}.` : undefined}
      above={<BackLink label="Taxes" onPress={() => router.dismissTo('/taxes')} />}
    >
      <View style={styles.group}>
        <View style={styles.words}>
          <Text type="heading">Presets for the Czech Republic</Text>
          <Text color="inkMuted">Numbers for {TAX_TEMPLATES_YEAR}, with an explanation and a source for each. You can change all of them later.</Text>
        </View>
        {presets.map(({ preset: { id, template, short }, result, problem }) => (
          <Choice key={id} id={id} name={template.name} about={short} inUse={inUse === id} result={income > 0 ? result : undefined} problem={problem} />
        ))}
      </View>
      <View style={styles.group}>
        <Text type="heading">Another country, or your own rules</Text>
        <Choice id={OWN_RULES} name="Your own rules" about="Start from nothing, and add fixed amounts or formulas." inUse={inUse === OWN_RULES} />
        <Choice id={WITHOUT_TAXES} name="No taxes" about="You enter your pay after tax, or don’t want taxes in your plan." inUse={inUse === WITHOUT_TAXES} />
      </View>
    </Page>
  );
}

interface ChoiceProps {
  id: TaxPreset['id'] | typeof OWN_RULES | typeof WITHOUT_TAXES;
  name: string;
  about: string;
  inUse: boolean;
  result?: TaxYear;
  problem?: string;
}

function Choice({ id, name, about, inUse, result, problem }: ChoiceProps) {
  const styles = useStyles();
  return (
    <Press hover="edge" role="button" onPress={() => router.push(`/taxes/presets/${id}`)} style={styles.row}>
      <View style={styles.words}>
        <View style={styles.name}>
          <Text type="subheading" role="none">
            {name}
          </Text>
          {inUse && <Badge>In use</Badge>}
        </View>
        <Text color="inkSoft">{about}</Text>
      </View>
      {result && (
        <View style={styles.numbers}>
          <Amount type="subheading" money={whole(result.taxes)} />
          <Text type="small" color="inkMuted">
            {(result.shareOfIncome * 100).toFixed(1)}% of income
          </Text>
        </View>
      )}
      {problem !== undefined && <Text color="loss">{problem}</Text>}
    </Press>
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
