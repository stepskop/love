import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** The fonts are part of the app, so they work offline and nothing is asked from Google. */
const files = { Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, JetBrainsMono_400Regular };

/** True once text can be drawn. Also when a font fails: the system font is better than no app. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts(files);
  useEffect(() => {
    if (error) console.warn('The fonts could not be loaded', error);
  }, [error]);
  return loaded || error !== null;
}

const family = (name: keyof typeof files, fallback: string) => (Platform.OS === 'web' ? `${name}, ${fallback}` : name);

/** Each weight is its own family, because Android can't choose a weight from one. So never set fontWeight as well. */
export const fontFamily = {
  400: family('Figtree_400Regular', 'system-ui, sans-serif'),
  600: family('Figtree_600SemiBold', 'system-ui, sans-serif'),
  700: family('Figtree_700Bold', 'system-ui, sans-serif'),
  mono: family('JetBrainsMono_400Regular', 'ui-monospace, monospace'),
};
