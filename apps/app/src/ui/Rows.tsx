import type { ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { chosen } from './choice';
import type { ColorName } from './colors';
import { Icon, type IconName } from './Icon';
import { FadeIn, useMoved } from './motion';
import { Press, PressText } from './Press';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { radius, size, space } from './tokens';

interface RowProps {
  name: string;
  /** Says when or what, not more numbers: "Due 18 Jan". */
  detail?: string;
  /** Before the name, such as the color of the item in the chart. */
  mark?: ReactNode;
  /** On the right: an Amount, a word or a button. */
  children?: ReactNode;
  /** Just saved. Shown for a moment after its form closed. A word replaces "Saved". */
  saved?: boolean | string;
}

/** Name on the left, amount on the right, and a line under it. With `onPress` it can be changed, and says so. */
export function ListRow({ name, detail, mark, children, saved = false, arrow = false, onPress }: RowProps & { /** Instead of the word "Edit", in a narrow list on a wide screen. It is then always one line, so that the list keeps its place. */ arrow?: boolean; onPress?(): void }) {
  const styles = useStyles();
  const inside = (hovered: boolean) => (
    <>
      {mark}
      {arrow ? <OneLine name={name} detail={detail} /> : <Words name={name} detail={detail} color="inkMuted" strong={onPress !== undefined} />}
      {saved && <Saved word={saved === true ? undefined : saved} />}
      <Right>{children}</Right>
      {onPress && <EditMark hovered={hovered} arrow={arrow} />}
    </>
  );
  if (!onPress) return <View style={[styles.row, styles.line, arrow && styles.oneLine]}>{inside(false)}</View>;
  return (
    <Press hover="line" role="button" onPress={onPress} style={[styles.row, styles.line, styles.tall, arrow && styles.oneLine]}>
      {inside}
    </Press>
  );
}

interface PickRowProps extends RowProps {
  picked?: boolean;
  /** Opens a form instead of picking something. A word replaces "Edit". */
  edit?: boolean | string;
  /** For the detail, when it says that something was changed here. */
  detailColor?: ColorName;
  /** For screen readers, when the row needs its context. It has everything that the row says. */
  fullLabel?: string;
  onPress(): void;
}

/** A row with space on its sides for a color, when it is picked or just saved. */
export function PickRow({ name, detail, mark, children, saved = false, picked = false, edit = false, detailColor = 'inkSoft', fullLabel, onPress }: PickRowProps) {
  const styles = useStyles();
  return (
    <Press hover={picked || saved ? 'none' : 'shade'} role="button" aria-label={fullLabel} {...(!edit && chosen(picked))} onPress={onPress} style={[styles.row, styles.pick, (picked || saved) && styles.picked]}>
      {(hovered) => (
        <>
          {mark}
          {/* Other colors can't be read on the tint. */}
          <Words name={name} detail={detail} color={picked || saved ? 'inkSoft' : detailColor} strong />
          {saved && <Saved word={saved === true ? undefined : saved} />}
          <Right>{children}</Right>
          {edit && <EditMark hovered={hovered} word={edit === true ? undefined : edit} />}
        </>
      )}
    </Press>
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
    <Press hover="edge" role="button" {...chosen(on)} onPress={onPress} style={[styles.choice, on && styles.choiceOn]}>
      {icon && <Icon name={icon} color="accentText" />}
      <View style={styles.words}>
        <Text type="bodyStrong">{name}</Text>
        <Text type="small" color="inkMuted">
          {detail}
        </Text>
      </View>
      <Icon name="forward" />
    </Press>
  );
}

/** Says for a moment that something was saved. */
export function Saved({ word = 'Saved' }: { word?: string }) {
  const styles = useStyles();
  return (
    <View role="status">
      <FadeIn style={styles.saved}>
        <Drawn>
          <Icon name="check" color="accentText" />
        </Drawn>
        <Text type="small" color="accentText">
          {word}
        </Text>
      </FadeIn>
    </View>
  );
}

/** The check appears from left to right, the way it is written. */
function Drawn({ children }: { children: ReactNode }) {
  const part = useMoved(100, 0);
  const width = useAnimatedStyle(() => ({ width: `${part.value}%` }));
  return (
    <View>
      <Animated.View style={[{ overflow: 'hidden' }, width]}>{children}</Animated.View>
    </View>
  );
}

/** At the end of a line that can be changed. The phone has no space for the word. */
function EditMark({ hovered, word = 'Edit', arrow = false }: { hovered: boolean; word?: string; arrow?: boolean }) {
  const styles = useStyles();
  const { wide } = useTheme();
  if (!wide || arrow) return <Icon name="forward" color="inkMuted" />;
  return (
    <PressText hovered={hovered} type="bodyStrong" style={styles.edit}>
      {word}
    </PressText>
  );
}

function Right({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.right}>{typeof children === 'string' ? <Text type="bodyStrong">{children}</Text> : children}</View>;
}

function Words({ name, detail, color, strong }: { name: string; detail?: string; color: ColorName; strong?: boolean }) {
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

function OneLine({ name, detail }: { name: string; detail?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.words}>
      <Text type="bodyStrong" numberOfLines={1}>
        {name}
        {detail !== undefined && <Text type="small" color="inkMuted">{` ${detail}`}</Text>}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[16], paddingVertical: space[12] },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  tall: { minHeight: size.touch },
  oneLine: { height: size.large, paddingVertical: 0 },
  pick: { minHeight: size.touch, paddingHorizontal: space[12], borderRadius: radius.row },
  picked: { backgroundColor: colors.accentTint },
  words: { flex: 1 }, // Long names wrap, amounts don't.
  saved: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  edit: { marginLeft: space[8] },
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
