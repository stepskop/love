import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { onComputer, PIN_LENGTH, type System } from '../../data/lock';
import { messageOf } from '../../data/StoreProvider';
import { FullSize, Logo, makeStyles, PinInput, space, Text } from '../../ui';
import { Link } from './Link';
import { deviceName } from './words';

interface ChoosePinProps {
  system: System;
  /** Fails with the reason when it can't be saved. */
  onChosen(pin: string): Promise<void>;
  onBack(): void;
}

/** Typed twice, because nobody sees what they type. */
export function ChoosePin(props: ChoosePinProps) {
  return (
    <FullSize>
      <Choosing {...props} />
    </FullSize>
  );
}

function Choosing({ system, onChosen, onBack }: ChoosePinProps) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const [first, setFirst] = useState<string>();
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState<string>();
  const [busy, setBusy] = useState(false);

  const type = async (next: string) => {
    if (busy) return;
    setWrong(undefined);
    setPin(next);
    if (next.length < PIN_LENGTH) return;
    setPin('');
    if (first === undefined) return setFirst(next);
    setFirst(undefined);
    if (next !== first) return setWrong('The two weren’t the same. Try again.');
    setBusy(true);
    try {
      await onChosen(next);
    } catch (reason) {
      setBusy(false);
      setWrong(messageOf(reason));
    }
  };
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.page, { paddingTop: top + space[16], paddingBottom: bottom + space[16] }]} keyboardShouldPersistTaps="handled">
      {onComputer(system) && <Logo size={72} />}
      <View style={styles.words}>
        <Text type={onComputer(system) ? 'heading' : 'title'} aria-level={1} aria-live="polite" style={styles.centered}>
          {first === undefined ? 'Choose a PIN' : 'Type it again'}
        </Text>
        <Text color="inkSoft" style={styles.centered}>
          Four digits, only for Love on this {deviceName(system)}.
        </Text>
      </View>
      <PinInput label="PIN" length={PIN_LENGTH} value={pin} onChange={(next) => void type(next)} wrong={wrong !== undefined} message={wrong} disabled={busy} />
      <Link label="Back" onPress={onBack} />
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.page },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space[20], paddingHorizontal: space[16] },
  words: { alignItems: 'center', gap: space[8] },
  centered: { textAlign: 'center' },
}));
