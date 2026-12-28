import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from './Text';

export interface LabelledProps {
  label: string;
  /** Under the field, such as what can be typed. */
  hint?: string;
  /** Says how to fix the mistake: "Start with https://". Replaces the hint. */
  error?: string;
}

/** The label above a field, and the hint or mistake under it. */
export function Labelled({ id, label, hint, error, children }: LabelledProps & { id: string; children: ReactNode }) {
  return (
    <View>
      <Text id={`${id}-label`} color="inkMuted" style={{ marginBottom: 6 }}>
        {label}
      </Text>
      {children}
      {(error ?? hint) !== undefined && (
        <Text id={`${id}-hint`} type="small" color={error === undefined ? 'inkMuted' : 'loss'} role={error === undefined ? undefined : 'alert'} style={{ marginTop: 6 }}>
          {error ?? hint}
        </Text>
      )}
    </View>
  );
}
