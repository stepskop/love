import { View } from 'react-native';

import { useAccount } from '../../data/StoreProvider';
import { ChoiceCard, makeStyles, space, useTheme } from '../../ui';
import { useNavigationContext } from '../navigation/NavigationProvider';
import { Page } from '../navigation/Page';
import { screenOf, SERVER } from '../navigation/places';
import { AppearanceCard } from './AppearanceCard';
import { ConnectedAppsCard } from './ConnectedAppsCard';
import { DataCard } from './DataCard';
import { LockCard } from './LockCard';

/** Where the data is, the connected apps and the look. The rest of Settings comes later. */
export function SettingsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  // On a wide screen it is in the navigation.
  const { people } = useAccount();
  const { jump } = useNavigationContext();
  if (!wide) {
    return (
      <Page title="Settings">
        <DataCard />
        {people && <ChoiceCard icon={SERVER.icon} name={SERVER.name} detail="Users and invites" onPress={() => jump(screenOf(SERVER))} />}
        <ConnectedAppsCard />
        <LockCard />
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
          <LockCard />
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
