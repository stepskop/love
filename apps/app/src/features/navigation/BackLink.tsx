import { Pressable } from 'react-native';

import { Icon, makeStyles, size, space, Text } from '../../ui';

/** Over the title of a screen that opened from another one. The label is the name of that one. */
export function BackLink({ label, onPress }: { label: string; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable role="button" aria-label={`Back to ${label}`} onPress={onPress} style={styles.back}>
      <Icon name="back" color="accentText" />
      <Text type="bodyStrong" color="accentText">
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  back: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: size.touch, alignSelf: 'flex-start', marginBottom: -space[12] },
}));
