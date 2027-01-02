import { View } from 'react-native';

import { makeStyles, Text, type TextProps } from '../../ui';

/** Takes the width of the widest of these texts and no height. What is beside it then stays in place when a shorter one is shown. */
export function WideAs({ texts, type }: { texts: string[]; type?: TextProps['type'] }) {
  const styles = useStyles();
  return (
    <View aria-hidden style={styles.wideAs}>
      <Text type={type} role="none">
        {[...new Set(texts)].join('\n')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wideAs: { height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' },
}));
