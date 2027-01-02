import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo, makeStyles, space, Text } from '../../ui';
import { BackLink } from '../navigation/BackLink';
import { TitleBar } from '../navigation/TitleBar';

interface AccountPageProps {
  /** What was just done. */
  done?: string;
  title: string;
  intro?: string;
  onBack?(): void;
  children: ReactNode;
}

/** The frame of what comes before the app: where the data is, signing in, and the first sync. */
export function AccountPage({ done, title, intro, onBack, children }: AccountPageProps) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TitleBar />
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + space[16], paddingBottom: bottom + space[28] }]} keyboardShouldPersistTaps="handled">
        {onBack && <BackLink onPress={onBack} />}
        <View style={styles.middle}>
          <View style={styles.content}>
            <View style={styles.brand}>
              <Logo size={34} />
              <Text type="heading" role="none">
                Love
              </Text>
            </View>
            {done !== undefined && (
              <Text role="status" color="inkMuted">
                {done}
              </Text>
            )}
            <View style={styles.title}>
              <Text type="title">{title}</Text>
              {intro !== undefined && <Text color="inkMuted">{intro}</Text>}
            </View>
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.page },
  page: { flexGrow: 1, paddingHorizontal: space[16] },
  middle: { flexGrow: 1, paddingTop: space[20], justifyContent: 'center', alignItems: 'center' },
  content: { width: '100%', maxWidth: 460, gap: space[20] },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  title: { gap: space[4] },
}));
