import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card, makeStyles, radius, space, Text, useTheme } from '../../ui';

/** Around a form. On a wide screen it has an outline, because it opens inside a list. On the phone it has its own screen. */
export function FormCard({ title, children }: { title?: string; children: ReactNode }) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) return <Card title={title}>{children}</Card>;
  return (
    <View style={styles.form}>
      {title !== undefined && <Text type="heading">{title}</Text>}
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  form: { marginVertical: space[8], padding: space[20], gap: space[20], borderWidth: 2, borderColor: colors.accent, borderRadius: radius.row, backgroundColor: colors.card },
}));
