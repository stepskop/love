import { useState } from 'react';
import { View } from 'react-native';

import { messageOf } from '../../data/StoreProvider';
import { Button, Dialog, makeStyles, space, Text, useTheme } from '../../ui';

interface QuestionProps {
  open: boolean;
  title: string;
  text: string;
  yes: string;
  busy: boolean;
  onYes(): void;
  onClose(): void;
}

export function Question({ open, title, text, yes, busy, onYes, onClose }: QuestionProps) {
  const { phone } = useTheme();
  return (
    <Dialog open={open} title={title} text={text} onClose={onClose}>
      <Button label={yes} look="main" wide={phone} disabled={busy} onPress={onYes} />
      <Button label="Cancel" wide={phone} disabled={busy} onPress={onClose} />
    </Dialog>
  );
}

export function Lines({ lines }: { lines: [name: string, value: string][] }) {
  const styles = useStyles();
  return (
    <View style={styles.lines}>
      {lines.map(([name, value]) => (
        <View key={name} style={styles.line}>
          <Text>{name}</Text>
          <Text type="bodyStrong" style={styles.value}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function Problem({ text }: { text: string | undefined }) {
  if (text === undefined) return null;
  return (
    <Text role="alert" color="loss">
      {text}
    </Text>
  );
}

/** Runs one thing at a time, and shows why it failed. `failed` says what that means. */
export function useAction() {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>, failed?: string) => {
    setError(undefined);
    setBusy(true);
    try {
      await work();
    } catch (reason) {
      setError([failed, messageOf(reason)].filter(Boolean).join(' '));
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, run, clear: () => setError(undefined) };
}

const useStyles = makeStyles(({ colors }) => ({
  lines: { borderBottomWidth: 1, borderColor: colors.line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: space[16], paddingVertical: space[12], borderTopWidth: 1, borderColor: colors.line },
  value: { flexShrink: 1, textAlign: 'right' },
}));
