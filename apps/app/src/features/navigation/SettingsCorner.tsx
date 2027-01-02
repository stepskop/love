import { Link, usePathname } from 'expo-router';
import type { ComponentRef, RefObject } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeIn, Icon, makeStyles, Press, radius, scrollBarWidth, size, SlidingColor, space, TITLE_BAR, useTheme } from '../../ui';
import { useNavigationContext } from './NavigationProvider';
import { isAt, pressed, SERVER, SETTINGS } from './places';

/** How far the icon is from the sides of its button. That much is over the edge of the cards, so the icon itself is above it. */
const AROUND = (size.touch - 24) / 2;
/** What a title has to leave free for it. */
export const CORNER = size.touch - AROUND + space[4];

/**
 * Settings on phones, right of the title of every page. There is one for all pages, so it stays while they slide.
 * The color of the current place comes here from `TabBar`. It stays in Server too, which opens from Settings.
 */
export function SettingsCorner({ inside }: { inside: RefObject<ComponentRef<typeof View> | null> }) {
  const styles = useStyles();
  const { scale } = useTheme();
  const path = usePathname();
  const { top } = useSafeAreaInsets();
  const { jump, color } = useNavigationContext();
  const at = isAt(path, SETTINGS);
  const here = at || isAt(path, SERVER);
  return (
    <View pointerEvents="box-none" style={[styles.over, here && styles.onTop, { top: TITLE_BAR + top + space[12] * scale, right: scrollBarWidth() }]}>
      <View pointerEvents="box-none" style={styles.page}>
        <Link href={SETTINGS.href} onPress={pressed(SETTINGS, path, jump)} asChild>
          <Press hover={here ? 'none' : 'shade'} role="link" aria-label={SETTINGS.name} aria-current={at ? 'page' : here || undefined} style={styles.button}>
            <SlidingColor place={SETTINGS.href} here={here} whereabouts={color} inside={inside} style={styles.pill} />
            {/* Until the color is there, the icon is as it was. */}
            {here && (
              <View style={styles.before}>
                <Icon name={SETTINGS.icon} />
              </View>
            )}
            {here ? (
              <FadeIn>
                <Icon name={SETTINGS.icon} color="onInk" />
              </FadeIn>
            ) : (
              <Icon name={SETTINGS.icon} />
            )}
          </Press>
        </Link>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors, scale }) => ({
  over: { position: 'absolute', left: 0 },
  // The color comes from the bar, over what is between them.
  onTop: { zIndex: 1 },
  page: { width: '100%', maxWidth: size.phone / scale, alignSelf: 'center', alignItems: 'flex-end', paddingHorizontal: space[16] - AROUND },
  button: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  before: { position: 'absolute', zIndex: -2 },
  pill: { borderRadius: radius.pill, backgroundColor: colors.ink },
}));
