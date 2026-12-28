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
  /** The choices, the main one first. */
  children: ReactNode;
  /** Escape, or the back button of Android. It must change nothing. */
  onClose(): void;
}

/** A question that must be answered before anything else. Only for what would otherwise be lost. */
export function Dialog({ open, title, text, children, onClose }: DialogProps) {
  const styles = useStyles();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} aria-label={title}>
      <View style={styles.screen}>
        <View style={styles.scrim} />
        <View style={styles.dialog}>
          <Text type="heading">{title}</Text>
          <Text color="inkSoft">{text}</Text>
          <View style={styles.choices}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  screen: { flex: 1, alignItems: 'center', justifyContent: wide ? 'center' : 'flex-end', padding: space[16] },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim, opacity: 0.55 },
  dialog: { width: '100%', maxWidth: 480, gap: space[12], padding: wide ? space[28] : space[20], borderRadius: radius.card, backgroundColor: colors.card },
  choices: { flexDirection: wide ? 'row' : 'column', flexWrap: wide ? 'wrap' : 'nowrap', alignItems: wide ? 'center' : 'stretch', gap: space[12], marginTop: space[8] },
}));
