import { View } from 'react-native';

import { Button, makeStyles, space, Text } from '../../ui';

interface FormButtonsProps {
  /** Why nothing was saved, or another form can't be opened. */
  problem?: string;
  save?: string;
  busy: boolean;
  onSave(): void;
  onCancel(): void;
  remove?: string;
  onRemove?(): void;
}

/** The end of a form. */
export function FormButtons({ problem, save = 'Save', busy, onSave, onCancel, remove = 'Remove', onRemove }: FormButtonsProps) {
  const styles = useStyles();
  return (
    <>
      {problem !== undefined && (
        <Text role="alert" color="loss">
          {problem}
        </Text>
      )}
      <View style={styles.buttons}>
        <Button label={save} look="main" disabled={busy} onPress={onSave} />
        <Button label="Cancel" disabled={busy} onPress={onCancel} />
        {onRemove && <Button label={remove} look="remove" disabled={busy} onPress={onRemove} />}
      </View>
    </>
  );
}

const useStyles = makeStyles(() => ({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
}));
