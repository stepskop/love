import { View } from 'react-native';

import { Button, FoldingList, makeStyles, space, Text } from '../../ui';

interface MessagesProps {
  error?: string;
  problem?: string;
  removed?: { name: string; /** What that means. */ note?: string };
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
      {/* Its space opens and closes together with the space of the line. */}
      <View style={styles.space}>
        <FoldingList>
          {removed && (
            <View key="removed" style={styles.removed}>
              <Text role="status">{removed.name} was removed.{removed.note !== undefined && ` ${removed.note}`}</Text>
              <Button label="Undo" look="text" onPress={() => void undo()} />
            </View>
          )}
        </FoldingList>
      </View>
    </>
  );
}

const useStyles = makeStyles(({ wide }) => {
  // The page leaves this between its parts, also when nothing was removed.
  const gap = wide ? space[20] : space[16];
  return {
    space: { marginBottom: -gap },
    removed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16], paddingBottom: gap },
  };
});
