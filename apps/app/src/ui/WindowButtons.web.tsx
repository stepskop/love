import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { shades } from './colors';
import { useTheme } from './theme';
import { frame, MOVES_WINDOW, PRESSED_IN_TITLE_BAR, TITLE_BAR, WINDOW_BUTTON } from './titleBar';

const LINE = { minimize: 'M0 5.5 H10', maximize: 'M1.5 0.5 H8.5 A1 1 0 0 1 9.5 1.5 V8.5 A1 1 0 0 1 8.5 9.5 H1.5 A1 1 0 0 1 0.5 8.5 V1.5 A1 1 0 0 1 1.5 0.5 Z', restore: 'M1.5 2.5 H6.5 A1 1 0 0 1 7.5 3.5 V8.5 A1 1 0 0 1 6.5 9.5 H1.5 A1 1 0 0 1 0.5 8.5 V3.5 A1 1 0 0 1 1.5 2.5 Z M2.5 0.5 H8 A1.5 1.5 0 0 1 9.5 2 V7.5', close: 'M0.5 0.5 L9.5 9.5 M9.5 0.5 L0.5 9.5' };
/** Every window on Windows has these on its close button. */
const CLOSING = { backgroundColor: '#C42B1C', color: '#FFFFFF' };

/**
 * The top of the window in the desktop app on Windows: it can be pulled there, and has the three buttons in the
 * corner. They are over everything, also over a form, so the window can always be closed. Put it before the
 * screens: the browser takes what can be pressed out of this area only if it comes later.
 */
export function WindowButtons() {
  const [maximized, setMaximized] = useState(false);
  const [covered, setCovered] = useState(false);
  useEffect(() => frame?.onMaximized(setMaximized), []);
  useEffect(() => frame?.onMaximizeHovered(setCovered), []);
  if (!frame) return null;
  return (
    <>
      <View style={styles.bar} />
      {createPortal(
        <View style={styles.buttons}>
          <WindowButton label="Minimize" line={LINE.minimize} onPress={frame.minimize} />
          <WindowButton label={maximized ? 'Restore' : 'Maximize'} line={maximized ? LINE.restore : LINE.maximize} hovered={covered} onPress={frame.maximize} />
          <WindowButton label="Close window" line={LINE.close} closes onPress={frame.close} />
        </View>,
        document.body,
      )}
    </>
  );
}

/** Like those of Windows: no focus, because it would leave an open form, and the keyboard has Alt+Space and Alt+F4. */
function WindowButton({ label, line, closes = false, hovered: covered = false, onPress }: { label: string; line: string; closes?: boolean; hovered?: boolean; onPress(): void }) {
  const { colors } = useTheme();
  const [pointed, setHovered] = useState(false);
  const hovered = pointed || covered;
  const closing = closes && hovered;
  return (
    <Pressable
      role="button"
      aria-label={label}
      tabIndex={-1}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...{ onMouseDown: (event: MouseEvent) => event.preventDefault() }}
      style={[styles.button, hovered && { backgroundColor: closing ? CLOSING.backgroundColor : shades(colors).quiet }]}
    >
      <Svg width={10} height={10} viewBox="0 0 10 10" aria-hidden>
        <Path d={line} fill="none" stroke={closing ? CLOSING.color : colors.ink} strokeWidth={1} />
      </Svg>
    </Pressable>
  );
}

/** Windows decides their size, not the app. */
const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, height: TITLE_BAR, ...MOVES_WINDOW },
  // Over the forms, which are at 9999.
  buttons: { position: 'fixed' as ViewStyle['position'], top: 0, right: 0, zIndex: 10_000, flexDirection: 'row', ...PRESSED_IN_TITLE_BAR },
  button: { width: WINDOW_BUTTON, height: TITLE_BAR, alignItems: 'center', justifyContent: 'center', cursor: 'auto' },
});
