import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from './Text';
import { makeStyles } from './theme';

export interface LabelledProps {
  label: string;
  /** Under the field, such as what can be typed. */
  hint?: string;
  /** Says how to fix the mistake: "Start with https://". Replaces the hint. */
  error?: string;
  /** Not drawn, because it is above a list of fields. Screen readers still say it. */
  hideLabel?: boolean;
}

/** The label above a field, and the hint or mistake under it. */
export function Labelled({ id, label, hint, error, hideLabel = false, children }: LabelledProps & { id: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View>
      {!hideLabel && (
        <Text id={`${id}-label`} color="inkMuted" style={styles.label}>
          {label}
        </Text>
      )}
      {children}
      {(error ?? hint) !== undefined && (
        <Text id={`${id}-hint`} type="small" color={error === undefined ? 'inkMuted' : 'loss'} role={error === undefined ? undefined : 'alert'} style={styles.hint}>
          {error ?? hint}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  label: { marginBottom: 6 },
  hint: { marginTop: 6 },
}));
