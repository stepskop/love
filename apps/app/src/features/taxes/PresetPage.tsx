import { formatMoney, taxPresets, uuidv7, type Month, type TaxPreset, type TaxRules } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card, Field, Text, useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { CURRENCY } from '../items/items';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import type { PlanData } from '../plan/plan';
import { useLayout } from './layout';
import { PresetExplained, UseFrom } from './Preset';
import { partsOf, setupOf, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';
import { WhenPaid, YearSummary } from './YearSummary';

/** The two choices after the presets, in the same place in the address. */
export const OWN_RULES = 'own-rules';
export const WITHOUT_TAXES = 'no-taxes';

/** One way to be taxed, and from when to use it. */
export function PresetPage({ id }: { id: string }) {
  const { data, error, year } = useTaxes();
  const loaded = (content: (data: PlanData) => ReactNode) => (data ? content(data) : <Waiting error={error} />);
  const above = <BackLink label="How are you taxed?" onPress={() => router.dismissTo('/taxes/presets')} />;
  if (id === OWN_RULES) {
    return (
      <Page title="Your own rules" intro="Start from nothing, and add fixed amounts or formulas." above={above}>
        {loaded(() => (
          <OwnRules year={year} />
        ))}
      </Page>
    );
  }
  if (id === WITHOUT_TAXES) {
    return (
      <Page title="No taxes" intro="You enter your pay after tax, or don’t want taxes in your plan." above={above}>
        {loaded(() => (
          <WithoutTaxes year={year} />
        ))}
      </Page>
    );
  }
  const preset = taxPresets.find((one) => one.id === id);
  if (!preset) return <Page title="Not a preset" intro="There is no preset at this address. Go back to choose one." above={above} children={null} />;
  return (
    <Page title={preset.template.name} intro={`Preset for the Czech tax system. ${preset.who}`} above={above}>
      {loaded((data) => (
        <Explained preset={preset} data={data} year={year} />
      ))}
    </Page>
  );
}

/** Saves how the user is taxed from a month on, and then shows it on the Taxes screen. */
function useStart() {
  const { startWith, startWithNone } = useTaxes();
  const { showSaved } = useFormsContext();
  // If saving fails and is tried again, it is still one copy.
  const id = useRef<string>(undefined);
  const started = useRef<Month>(undefined);
  return {
    /** Uses a copy of `taxes`, or no taxes. */
    start: async (taxes: (TaxRules & { name: string }) | undefined, from: Month) => {
      id.current ??= uuidv7(Date.now(), getRandomBytes(10));
      await (taxes ? startWith(id.current, taxes, from) : startWithNone(from));
      showSaved(from);
      started.current = from;
    },
    toTaxes: () => router.dismissTo({ pathname: '/taxes', params: started.current ? { from: started.current } : {} }),
  };
}

function Explained({ preset, data, year }: { preset: TaxPreset; data: PlanData; year: number }) {
  const layout = useLayout();
  const { wide } = useTheme();
  const { start, toTaxes } = useStart();
  const setup = setupOf(preset);
  const { result, problem } = yearWith(setup, data, year);
  if (!result) return <Text color="loss">{problem}</Text>;
  const { income, leftToLimit } = result;
  const summary = (
    <View style={layout.summary}>
      <YearSummary {...result} parts={partsOf(result, [{ setup, entries: result.entries }])} year={year}>
        {income > 0 && <WhenPaid result={result} />}
        {income > 0 && leftToLimit !== undefined && (
          <Text type="bodyStrong" color={leftToLimit < 0 ? 'loss' : 'profit'}>
            {formatMoney({ minor: Math.abs(leftToLimit), currency: CURRENCY })} {leftToLimit < 0 ? 'over' : 'below'} the limit
          </Text>
        )}
        {/* Under the summary, because it is the next step after reading it. */}
        <UseFrom
          year={year}
          label="Use this preset"
          note="It becomes your own copy. You can change every number in it, and go back to no taxes at any time."
          onUse={(from) => start(preset.template, from)}
          onClose={toTaxes}
        />
      </YearSummary>
    </View>
  );
  return (
    <View style={layout.columns}>
      {!wide && summary}
      <View style={layout.main}>
        <PresetExplained preset={preset} />
      </View>
      {wide && summary}
    </View>
  );
}

function OwnRules({ year }: { year: number }) {
  const layout = useLayout();
  const { start, toTaxes } = useStart();
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const typed = name.trim();
  return (
    <View style={layout.form}>
      <Card>
        <Field label="Name" value={name} onChangeText={setName} hint="Such as the kind of job, or the country." error={tried && !typed ? 'Enter a name' : undefined} autoFocus />
        <UseFrom
          year={year}
          label="Use these rules"
          note="Then add your taxes and a yearly income limit on the Taxes screen."
          onUse={typed ? (from) => start({ name: typed, values: [], rules: [] }, from) : undefined}
          onWrong={() => setTried(true)}
          onClose={toTaxes}
        />
      </Card>
    </View>
  );
}

function WithoutTaxes({ year }: { year: number }) {
  const layout = useLayout();
  const { start, toTaxes } = useStart();
  return (
    <View style={layout.form}>
      <Card>
        <UseFrom
          year={year}
          label="Stop counting taxes"
          note="What you enter under Incomes is then counted as money you keep. Months before keep the taxes they had."
          onUse={(from) => start(undefined, from)}
          onClose={toTaxes}
        />
      </Card>
    </View>
  );
}
