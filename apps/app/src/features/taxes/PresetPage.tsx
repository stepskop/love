import { taxPresets, uuidv7, type Month, type TaxPreset } from '@love/core';
import { getRandomBytes } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';

import { Text, useTheme } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import type { PlanData } from '../plan/plan';
import { useLayout } from './layout';
import { PresetExplained, PresetUse } from './Preset';
import { SetupSummary } from './SetupSummary';
import { setupOf, yearWith } from './taxes';
import { useTaxes } from './TaxesProvider';

/** What one preset means, and from when to use it. */
export function PresetPage({ id }: { id: string }) {
  const layout = useLayout();
  const { data, error, year } = useTaxes();
  const preset = taxPresets.find((one) => one.id === id);
  return (
    <Page title={preset?.template.name ?? 'Not a preset'} above={<BackLink label="How are you taxed?" onPress={() => router.dismissTo('/taxes/presets')} />}>
      {preset ? (
        <Text color="inkSoft" style={layout.intro}>
          Preset for the Czech tax system. {preset.who}
        </Text>
      ) : (
        <Text color="inkSoft">There is no preset at this address. Go back to choose one.</Text>
      )}
      {!data && <Text role="status">{error ?? 'Opening your data…'}</Text>}
      {preset && data && <Explained preset={preset} data={data} year={year} />}
    </Page>
  );
}

function Explained({ preset, data, year }: { preset: TaxPreset; data: PlanData; year: number }) {
  const layout = useLayout();
  const { wide } = useTheme();
  const { usePreset: save } = useTaxes();
  const { showSaved } = useFormsContext();
  // If saving fails and is tried again, it is still one setup.
  const id = useRef<string>(undefined);
  const onUse = async (from: Month) => {
    id.current ??= uuidv7(Date.now(), getRandomBytes(10));
    await save(id.current, preset, from);
    showSaved(id.current);
  };
  const setup = setupOf(preset);
  const { result, problem } = yearWith(setup, data, year);
  if (!result) return <Text color="loss">{problem}</Text>;
  const summary = (
    <View style={layout.summary}>
      <SetupSummary setup={setup} result={result} year={year}>
        <PresetUse
          year={year}
          leftToLimit={result.income > 0 ? result.leftToLimit : undefined}
          onUse={onUse}
          onClose={() => router.dismissTo({ pathname: '/taxes/setups', params: { setup: id.current } })}
        />
      </SetupSummary>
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
