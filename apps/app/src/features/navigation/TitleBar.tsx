import { View } from 'react-native';

import { MAC_BUTTONS, makeStyles, space, Text, TITLE_BAR } from '../../ui';
import { LogoInPlace } from '../opening/Opening';

/** Keeps the room of the title bar over a page without `TopNav`, in the desktop app on Windows and on the Mac. */
export function TitleBar({ named = false }: { /** With the logo, where the page doesn't have it. */ named?: boolean }) {
  const styles = useStyles();
  if (TITLE_BAR === 0) return null;
  return (
    <View style={[{ height: TITLE_BAR }, styles.bar]}>
      {named && (
        <>
          <LogoInPlace size={28} />
          <Text type="subheading" role="none">
            Love
          </Text>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors, scale }) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[8], paddingLeft: MAC_BUTTONS / scale || space[12], backgroundColor: colors.page },
}));
