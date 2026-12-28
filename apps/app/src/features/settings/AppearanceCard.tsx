import { View } from 'react-native';

import { Card, ColorPicker, makeStyles, TabSwitch, Text, useAppearance, type Appearance } from '../../ui';

const MODES: { value: Appearance['mode']; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Changes at once and is saved at once, so there is no Save. */
export function AppearanceCard() {
  const styles = useStyles();
  const { appearance, setAppearance } = useAppearance();
  return (
    <Card title="Appearance">
      <View style={styles.labelled}>
        <Text color="inkMuted">Theme</Text>
        <TabSwitch label="Theme" value={appearance.mode} options={MODES} onChange={(mode) => setAppearance({ ...appearance, mode })} />
      </View>
      <View style={styles.labelled}>
        <Text color="inkMuted">Color</Text>
        <ColorPicker value={appearance.accent} onChange={(accent) => setAppearance({ ...appearance, accent })} />
        <Text type="small" color="inkMuted" style={styles.note}>
          Profit stays green and losses red-orange in every color.
        </Text>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  labelled: { gap: 6 },
  note: { marginTop: 4 },
}));
