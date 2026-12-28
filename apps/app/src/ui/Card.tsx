import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, space } from './tokens';

interface CardProps {
  title?: string;
  /** Its number matters more than its title. */
  quiet?: boolean;
  /** As tall as the cards next to it. */
  tall?: boolean;
  children: ReactNode;
}

/** Holds one subject. Never put a card in a card. */
export function Card({ title, quiet = false, tall = false, children }: CardProps) {
  const styles = useStyles();
  return (
    <View style={[styles.card, tall && styles.tall]}>
      {title !== undefined && <Text type={quiet ? 'subheading' : 'heading'} aria-level={2}>{title}</Text>}
      {children}
    </View>
  );
}

/** A warning that needs a decision, inside the card it is about. Only for money problems. */
export function Note({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <View style={styles.note} role="alert">
      <Text color="onLossTint">{children}</Text>
    </View>
  );
}

/** Marks the one item that is active: "In use". Not for statuses in a list. */
/** `quiet` is for what is good to know, not for what is on. */
export function Badge({ children, quiet = false }: { children: string; quiet?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.badge, quiet && styles.quiet]}>
      <Text type="small" strong color={quiet ? 'accentText' : 'onAccent'}>
        {children}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    paddingVertical: wide ? space[28] : space[20],
    paddingHorizontal: wide ? space[28] : space[16],
    gap: wide ? space[20] : space[14],
  },
  tall: { flex: 1 },
  note: { padding: space[14], borderRadius: radius.field, backgroundColor: colors.lossTint },
  badge: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 10, borderRadius: radius.field, backgroundColor: colors.accent },
  quiet: { backgroundColor: colors.accentTint },
}));
