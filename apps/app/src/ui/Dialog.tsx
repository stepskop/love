import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useRoom } from './room';
import { Text } from './Text';
import { makeStyles } from './theme';
import { TITLE_BAR } from './titleBar';
import { radius, space } from './tokens';

interface DialogProps {
  open: boolean;
  /** The question: "Save your changes?" */
  title: string;
  /** What is at stake, in one sentence. */
  text?: string;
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
  const { top } = useSafeAreaInsets();
  const room = useRoom();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} aria-label={title}>
      {/* Its padding is only for the keyboard. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <View style={[styles.screen, { paddingTop: Math.max(top, room.top, TITLE_BAR) + space[16], paddingBottom: room.bottom + space[16] }]}>
          <View style={styles.veil} />
          <View style={[styles.dialog, wide && styles.wide]}>
            {/* With a keyboard, the screen can be too low for all of it. */}
            <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text type="heading">{title}</Text>
              {text !== undefined && <Text color="inkSoft">{text}</Text>}
              {details}
              <View style={styles.choices}>{children}</View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles(({ colors, phone }) => ({
  fill: { flex: 1 },
  screen: { flex: 1, alignItems: 'center', justifyContent: phone ? 'flex-end' : 'center', paddingHorizontal: space[16] },
  veil: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.veil },
  dialog: { width: '100%', maxWidth: 480, flexShrink: 1, borderRadius: radius.card, backgroundColor: colors.card, overflow: 'hidden' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: space[12], padding: phone ? space[20] : space[28] },
  wide: { maxWidth: 560 },
  choices: { flexDirection: phone ? 'column' : 'row', flexWrap: phone ? 'nowrap' : 'wrap', alignItems: phone ? 'stretch' : 'center', gap: space[12], marginTop: space[8] },
}));
