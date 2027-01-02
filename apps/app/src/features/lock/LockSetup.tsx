import { useState } from 'react';
import { View } from 'react-native';

import { onComputer, type AppLock, type UnlockWith, type Ways } from '../../data/lock';
import { messageOf } from '../../data/StoreProvider';
import { Button, makeStyles, RadioCards, space, Text, useTheme } from '../../ui';
import { AccountPage } from '../account/AccountPage';
import { ChoosePin } from './ChoosePin';
import { deviceName, waysToUnlock } from './words';

const DETAILS: Record<UnlockWith, string> = {
  device: 'There is no new code to remember.',
  either: 'A separate four-digit code, just for this app.',
  pin: 'A separate four-digit code, just for this app.',
};

/** The last question before the app, once on each device. */
export function LockSetup({ lock, ways }: { lock: AppLock; ways: Ways }) {
  const styles = useStyles();
  const { phone } = useTheme();
  const { system } = lock.owner;
  const all = waysToUnlock(system, ways);
  // Only a PIN is for Settings, where there is something better.
  const offered = all.length > 1 ? all.slice(0, 2) : all;
  const [chosen, setChosen] = useState<UnlockWith>(offered[0]!.value);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string>();
  const turnOn = (pin?: string) => lock.change({ on: true, with: chosen, afterMs: lock.now.afterMs }, pin);

  if (choosing) return <ChoosePin system={system} onChosen={turnOn} onBack={() => setChoosing(false)} />;
  const needsPin = chosen !== 'device';
  const computer = onComputer(system);
  return (
    <AccountPage title="Lock Love?" intro={`Then nobody sees your money when you ${computer ? `leave your ${deviceName(system)} open` : 'hand them your phone'}.`}>
      {offered.length > 1 ? (
        <RadioCards<UnlockWith> label="How to unlock Love" value={chosen} onChange={setChosen} options={offered.map(({ value, label }) => ({ value, name: label, detail: DETAILS[value] }))} />
      ) : (
        <Text>Love asks for a four-digit PIN, just for this app.</Text>
      )}
      {error !== undefined && (
        <Text role="alert" color="loss">
          {error}
        </Text>
      )}
      <View style={styles.buttons}>
        <Button
          label={needsPin ? 'Choose a PIN' : 'Turn on the lock'}
          look="main"
          wide={phone}
          onPress={() => (needsPin ? setChoosing(true) : void turnOn().catch((reason) => setError(messageOf(reason))))}
        />
        <Button label="Not now" wide={phone} onPress={() => lock.notNow()} />
      </View>
      <Text type="small" color="inkMuted">
        Love locks again {computer ? 'after 15 minutes without use' : 'when you’re away for a minute'}. You can change all of this in Settings.
      </Text>
    </AccountPage>
  );
}

const useStyles = makeStyles(({ phone }) => ({
  buttons: { flexDirection: phone ? 'column' : 'row', flexWrap: 'wrap', gap: space[12] },
}));
