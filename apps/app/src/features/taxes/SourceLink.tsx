import type { TaxSource } from '@love/core';
import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { makeStyles, PressText, size, space } from '../../ui';

/** Opens a page outside the app, where a number comes from. */
export function SourceLink({ name, url }: TaxSource) {
  const styles = useStyles();
  const [hovered, setHovered] = useState(false);
  return (
    <View style={styles.around} onPointerEnter={({ nativeEvent }) => setHovered(nativeEvent.pointerType === 'mouse')} onPointerLeave={() => setHovered(false)}>
      <Link href={url as Href} target="_blank" style={styles.link}>
        <PressText hovered={hovered} type="small" style={styles.text}>
          {name}
        </PressText>
      </Link>
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  // As high as a finger needs, without a gap in the text around it.
  around: { alignSelf: 'flex-start', marginVertical: wide ? -space[12] : -space[8] },
  link: { minHeight: size.touch, paddingVertical: space[12] },
  text: { textDecorationLine: 'underline' },
}));
