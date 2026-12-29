import type { ReactNode } from 'react';
import { Modal, View } from 'react-native';

import { Text } from './Text';
import { makeStyles } from './theme';
import { radius, space } from './tokens';

interface DialogProps {
  open: boolean;
  /** The question: "Save your changes?" */
  title: string;
  /** What is at stake, in one sentence. */
  text: string;
  /** More under the text, such as what stays, or why it failed. */
  details?: ReactNode;
  /** Room for three choices beside each other. */
  wide?: boolean;
  /** The choices, the main one first. */
  children: ReactNode;
  /** Escape, or the back button of Android. It must change nothing. */
  onClose(): void;
}

/** A question that must be answered before anything else. Only for what would otherwise be lost. */
export function Dialog({ open, title, text, details, wide = false, children, onClose }: DialogProps) {
  const styles = useStyles();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} aria-label={title}>
      <View style={styles.screen}>
        <View style={styles.veil} />
        <View style={[styles.dialog, wide && styles.wide]}>
          <Text type="heading">{title}</Text>
          <Text color="inkSoft">{text}</Text>
          {details}
          <View style={styles.choices}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors, phone }) => ({
  screen: { flex: 1, alignItems: 'center', justifyContent: phone ? 'flex-end' : 'center', padding: space[16] },
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.veil },
  dialog: { width: '100%', maxWidth: 480, gap: space[12], padding: phone ? space[20] : space[28], borderRadius: radius.card, backgroundColor: colors.card },
  wide: { maxWidth: 560 },
  choices: { flexDirection: phone ? 'column' : 'row', flexWrap: phone ? 'nowrap' : 'wrap', alignItems: phone ? 'stretch' : 'center', gap: space[12], marginTop: space[8] },
}));
