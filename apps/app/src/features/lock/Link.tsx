import { makeStyles, Press, size, space, Text } from '../../ui';

/** In the color of the text, because the accent is hard to read on the blurred page. */
export function Link({ label, onPress }: { label: string; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" onPress={onPress} style={styles.link}>
      <Text type="bodyStrong" style={styles.underlined}>
        {label}
      </Text>
    </Press>
  );
}

const useStyles = makeStyles(() => ({
  link: { minHeight: size.touch, justifyContent: 'center', paddingHorizontal: space[12] },
  underlined: { textDecorationLine: 'underline' },
}));
