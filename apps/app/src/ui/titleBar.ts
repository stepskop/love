import { Platform, type ViewStyle } from 'react-native';

/** What the buttons of the window do. Only in the desktop app on Windows, where the page draws the title bar. */
export const frame = Platform.OS === 'web' && typeof window !== 'undefined' ? window.loveDesktop?.frame : undefined;

/** As high as the slim navigation, which fills it on a wide screen. Not scaled, like the title bars of other apps. */
const HEIGHT = 48;
/** How much of the top of the window belongs to the title bar. Nothing else may be there, because pressing it moves the window. */
export const TITLE_BAR = frame ? HEIGHT : 0;
export const WINDOW_BUTTON = 46;
export const WINDOW_BUTTONS = 3 * WINDOW_BUTTON;

/** The window moves when this is pulled, and Windows opens its menu there. React Native doesn't know this style. */
export const MOVES_WINDOW = { appRegion: 'drag' } as ViewStyle;
/** For what can be pressed in the title bar. */
export const PRESSED_IN_TITLE_BAR = { appRegion: 'no-drag' } as ViewStyle;
