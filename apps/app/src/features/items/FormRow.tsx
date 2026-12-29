import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { ListRow, makeStyles, PickRow, space, useTheme } from '../../ui';

/** A line that opens a form. */
export function FormRow({ action = 'Edit', ...props }: Omit<ComponentProps<typeof PickRow>, 'picked' | 'edit'> & { action?: string }) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide) return <ListRow {...props} />;
  return (
    <View style={styles.line}>
      <View style={styles.pick}>
        <PickRow {...props} edit={action} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  // The row has its own space on the sides, for the color when it was just saved.
  pick: { marginHorizontal: -space[12] },
}));
