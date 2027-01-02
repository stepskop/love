import { View } from 'react-native';

import { Press, PressText } from './Press';
import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

export interface NoticeBarProps {
  text: string;
  /** Something went wrong, so a screen reader says it at once. */
  alert?: boolean;
  /** What can be done about it, in a word: "Undo". */
  action?: { label: string; onPress(): void };
}

/** What just happened, or that nothing can be saved now. `NoticeProvider` puts it over the bottom of the page. */
export function NoticeBar({ text, alert = false, action }: NoticeBarProps) {
  const styles = useStyles();
  return (
    <View testID="notice" style={styles.bar}>
      <Text role={alert ? 'alert' : 'status'} color="onInk" style={styles.text}>
        {text}
      </Text>
      {action && (
        <Press hover="none" role="button" onPress={action.onPress} style={styles.action}>
          {(hovered) => (
            <PressText hovered={hovered} type="bodyStrong" color="onInk">
              {action.label}
            </PressText>
          )}
        </Press>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[8], maxWidth: size.form, minHeight: size.large, paddingLeft: space[20], paddingRight: space[8], borderRadius: radius.pill, backgroundColor: colors.ink },
  text: { flexShrink: 1, paddingVertical: space[12], paddingRight: space[12] },
  action: { minHeight: size.touch, minWidth: size.touch, paddingHorizontal: space[12], alignItems: 'center', justifyContent: 'center' },
}));
