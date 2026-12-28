import type { TaxSource } from '@love/core';
import { Link, type Href } from 'expo-router';

import { makeStyles, size, space, Text } from '../../ui';

/** Opens a page outside the app, where a number comes from. */
export function SourceLink({ name, url }: TaxSource) {
  const styles = useStyles();
  return (
    <Link href={url as Href} target="_blank" style={styles.link}>
      <Text type="small" color="accentText" style={styles.text}>
        {name}
      </Text>
    </Link>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  // As high as a finger needs, without a gap in the text around it.
  link: { alignSelf: 'flex-start', minHeight: size.touch, paddingVertical: space[12], marginVertical: wide ? -space[12] : -space[8] },
  text: { textDecorationLine: 'underline' },
}));
