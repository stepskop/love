import type { ComponentProps, ReactNode } from 'react';
import { View } from 'react-native';

import { ListRow, makeStyles, PickRow, space, useTheme } from '../../ui';

/** A line that opens a form. On a wide screen, `form` takes its place while it is open. */
export function FormRow({ form, ...row }: Omit<ComponentProps<typeof PickRow>, 'picked' | 'edit'> & { form?: ReactNode }) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) return <ListRow {...row} />;
  if (form) return form;
  return (
    <View style={styles.line}>
      <View style={styles.pick}>
        <PickRow {...row} edit />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  // The row has its own space on the sides, for the color when it was just saved.
  pick: { marginHorizontal: -space[12] },
}));
