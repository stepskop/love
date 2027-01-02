import { View } from 'react-native';

import { makeStyles, space, useTheme } from '../../ui';
import { Page } from '../navigation/Page';
import { AppearanceCard } from './AppearanceCard';
import { ConnectedAppsCard } from './ConnectedAppsCard';
import { DataCard } from './DataCard';

/** Where the data is, the connected apps and the look. The rest of Settings comes later. */
export function SettingsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) {
    return (
      <Page title="Settings">
        <DataCard />
        <ConnectedAppsCard />
        <AppearanceCard />
      </Page>
    );
  }
  return (
    <Page title="Settings">
      <View style={styles.columns}>
        <View style={styles.column}>
          <DataCard />
          <ConnectedAppsCard />
        </View>
        <View style={styles.column}>
          <AppearanceCard />
        </View>
      </View>
    </Page>
  );
}

const useStyles = makeStyles(() => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  column: { flex: 1, gap: space[20] },
}));
