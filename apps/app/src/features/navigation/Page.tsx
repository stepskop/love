import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { describeStatus } from '../../data/describe';
import { useStatus } from '../../data/StoreProvider';
import { makeStyles, size, space, Text, useTheme } from '../../ui';
import { TopNav } from './TopNav';

interface PageProps {
  /** The Overview has none on a wide screen: its main number is the title. */
  title?: string;
  /** Over the title, such as a link back. */
  above?: ReactNode;
  /** Under the title, in a sentence or two. */
  intro?: string;
  /** Right of the title on a wide screen. */
  beside?: ReactNode;
  children: ReactNode;
}

/** The frame of every screen: its title, the space around it, and a warning when nothing can be saved. */
export function Page({ title, intro, above, beside, children }: PageProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const focused = useIsFocused();
  const { top } = useSafeAreaInsets();
  const status = useStatus();
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.fill} contentContainerStyle={[styles.page, !wide && { paddingTop: top + space[16] }]} keyboardShouldPersistTaps="handled">
        {/* The screens under this one are still there, and would have it too. */}
        {wide && focused && <TopNav />}
        {above}
        {title !== undefined && (
          <View style={styles.top}>
            <View style={styles.title}>
              <Text type="title">{title}</Text>
              {intro !== undefined && <Text color="inkMuted">{intro}</Text>}
            </View>
            {beside}
          </View>
        )}
        {status?.kind === 'offline' && (
          <Text role="alert" color="loss">
            {describeStatus(status)}
          </Text>
        )}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles(({ colors, wide, scale }) => ({
  fill: { flex: 1, backgroundColor: colors.page },
  page: {
    width: '100%',
    maxWidth: wide ? size.page + 2 * space[20] : size.phone / scale,
    alignSelf: 'center',
    paddingHorizontal: wide ? space[20] : space[16],
    paddingTop: space[16],
    paddingBottom: wide ? space[56] : space[28],
    gap: wide ? space[20] : space[16],
  },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: space[20] },
  title: { flexShrink: 1, maxWidth: 760, gap: space[8] },
}));
