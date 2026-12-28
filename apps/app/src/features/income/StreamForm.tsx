import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { messageOf } from '../../data/StoreProvider';
import { Button, Card, Field, makeStyles, space, Text } from '../../ui';
import type { Stream } from './income';

interface StreamFormProps {
  /** Missing for a new one. */
  stream?: Stream;
  notice?: string;
  onChanged(unsaved: boolean): void;
  onSave(name: string): Promise<void>;
  onCancel(): void;
  onRemove?(): Promise<void>;
}

export function StreamForm({ stream, notice, onChanged, onSave, onCancel, onRemove }: StreamFormProps) {
  const styles = useStyles();
  const [name, setName] = useState(stream?.name ?? '');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const unsaved = name !== (stream?.name ?? '');
  useEffect(() => onChanged(unsaved), [unsaved]);

  const run = async (action: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setProblem(`${failed} ${messageOf(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    setTried(true);
    if (name.trim()) void run(() => onSave(name.trim()), 'This was not saved.');
  };

  return (
    <Card title={stream ? 'Edit stream' : 'New stream'}>
      <Field
        label="Name"
        value={name}
        onChangeText={setName}
        hint="A client or a job. Its pay, bonuses and deductions are items inside it."
        error={tried && !name.trim() ? 'Enter a name' : undefined}
        autoFocus={!stream}
        onSubmit={save}
      />
      {(problem ?? notice) !== undefined && (
        <Text role="alert" color="loss">
          {problem ?? notice}
        </Text>
      )}
      <View style={styles.buttons}>
        <Button label="Save" look="main" disabled={busy} onPress={save} />
        <Button label="Cancel" disabled={busy} onPress={onCancel} />
        {onRemove && <Button label="Remove with its items" look="remove" disabled={busy} onPress={() => void run(onRemove, 'This was not removed.')} />}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
}));
