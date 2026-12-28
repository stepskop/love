import { View } from 'react-native';

import { Button, makeStyles, space, Text } from '../../ui';

interface MessagesProps {
  error?: string;
  problem?: string;
  removed?: { name: string };
  undo(): Promise<void>;
}

/** Over the list: what went wrong, and what was removed last. */
export function Messages({ error, problem, removed, undo }: MessagesProps) {
  const styles = useStyles();
  return (
    <>
      {(problem ?? error) !== undefined && (
        <Text role="alert" color="loss">
          {problem ?? error}
        </Text>
      )}
      {removed && (
        <View style={styles.removed}>
          <Text role="status">{removed.name} was removed.</Text>
          <Button label="Undo" look="text" onPress={() => void undo()} />
        </View>
      )}
    </>
  );
}

const useStyles = makeStyles(() => ({
  removed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
