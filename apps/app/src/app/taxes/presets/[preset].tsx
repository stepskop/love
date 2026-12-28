import { useLocalSearchParams } from 'expo-router';

import { PresetPage } from '../../../features/taxes/PresetPage';

export default function Preset() {
  const { preset } = useLocalSearchParams<{ preset: string }>();
  return <PresetPage id={preset} />;
}
