import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { chosen } from './choice';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

interface RowProps {
  name: string;
  /** Says when or what, not more numbers: "Due 18 Jan". */
  detail?: string;
  /** On the right: an Amount, a word or a button. */
  children?: ReactNode;
}

/** Name on the left, amount on the right, and a line under it. */
export function ListRow({ name, detail, children }: RowProps) {
  const styles = useStyles();
  return (
    <View style={[styles.row, styles.line]}>
      <Words name={name} detail={detail} color="inkMuted" />
      <View style={styles.right}>{typeof children === 'string' ? <Text type="bodyStrong">{children}</Text> : children}</View>
    </View>
  );
}

/** A row that can be picked, such as an item whose form is beside the list. */
export function PickRow({ name, detail, children, picked, onPress }: RowProps & { picked: boolean; onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable role="button" {...chosen(picked)} onPress={onPress} style={[styles.row, styles.pick, picked && styles.picked]}>
      <Words name={name} detail={detail} color="inkSoft" strong />
      <View style={styles.right}>{typeof children === 'string' ? <Text type="bodyStrong">{children}</Text> : children}</View>
    </Pressable>
  );
}

interface ChoiceCardProps {
  icon?: IconName;
  name: string;
  detail: string;
  /** Has an outline. */
  on?: boolean;
  onPress(): void;
}

/** A big choice that needs a sentence. It moves on when pressed. Sits on the page, not in a card. */
export function ChoiceCard({ icon, name, detail, on = false, onPress }: ChoiceCardProps) {
  const styles = useStyles();
  return (
    <Pressable role="button" {...chosen(on)} onPress={onPress} style={[styles.choice, on && styles.choiceOn]}>
      {icon && <Icon name={icon} color="accentText" />}
      <View style={styles.words}>
        <Text type="bodyStrong">{name}</Text>
        <Text type="small" color="inkMuted">
          {detail}
        </Text>
      </View>
      <Icon name="forward" />
    </Pressable>
  );
}

function Words({ name, detail, color, strong }: { name: string; detail?: string; color: 'inkMuted' | 'inkSoft'; strong?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.words}>
      <Text type={strong ? 'bodyStrong' : 'body'}>{name}</Text>
      {detail !== undefined && (
        <Text type="small" color={color}>
          {detail}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], paddingVertical: space[12] },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pick: { minHeight: size.touch, paddingHorizontal: space[12], borderRadius: radius.row },
  picked: { backgroundColor: colors.accentTint },
  words: { flex: 1 }, // Long names wrap, amounts don't.
  right: { flexShrink: 0, maxWidth: '70%' },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[16],
    paddingVertical: 18,
    paddingHorizontal: space[20],
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  choiceOn: { borderColor: colors.accent },
}));
