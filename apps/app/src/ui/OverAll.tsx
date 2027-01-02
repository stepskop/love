import type { ReactNode } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';

interface OverAllProps {
  /** For screen readers. */
  label: string;
  /** Escape, or the back button of Android. */
  onBack?(): void;
  /** No modal is open yet, such as while Love opens. */
  alone?: boolean;
  children: ReactNode;
}

/** Covers everything, also open forms and their questions. An iPhone can't open a second modal from the page, but it has this. */
export function OverAll({ label, onBack, alone = false, children }: OverAllProps) {
  const { height } = useSafeAreaFrame();
  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay>
        <View style={StyleSheet.absoluteFill}>{children}</View>
      </FullWindowOverlay>
    );
  }
  // A modal that is there from the first moment is too low on Android. React Native doesn't get its real height then.
  if (Platform.OS === 'android' && alone) return <View style={StyleSheet.absoluteFill}>{children}</View>;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" aria-label={label} onRequestClose={() => onBack?.()}>
      {/* After another app, a modal on Android is too low for a moment, and the app would be seen under it. */}
      <View style={[styles.all, Platform.OS === 'android' && { minHeight: height }]}>{children}</View>
    </Modal>
  );
}

const styles = StyleSheet.create({ all: { flex: 1 } });
