import { View } from 'react-native';

import { makeStyles, space, useTheme } from '../../ui';
import { Page } from '../navigation/Page';
import { AppearanceCard } from './AppearanceCard';
import { DataCard } from './DataCard';

/** The sync status and the look. The rest of Settings comes with accounts, invoices and investments. */
export function SettingsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) {
    return (
      <Page title="Settings">
        <DataCard />
        <AppearanceCard />
      </Page>
    );
  }
  return (
    <Page title="Settings">
      <View style={styles.columns}>
        <View style={styles.column}>
          <DataCard />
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
  column: { flex: 1 },
}));
