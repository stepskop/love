import { Icon, makeStyles, Press, PressText, size, space } from '../../ui';

/** Over the title of a screen that opened from another one. The label is the name of that one, if it has one. */
export function BackLink({ label, onPress }: { label?: string; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" aria-label={label && `Back to ${label}`} onPress={onPress} style={styles.back}>
      {(hovered) => (
        <>
          <Icon name="back" color={hovered ? 'accentTextHover' : 'accentText'} />
          <PressText hovered={hovered} type="bodyStrong">
            {label ?? 'Back'}
          </PressText>
        </>
      )}
    </Press>
  );
}

const useStyles = makeStyles(() => ({
  back: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: size.touch, alignSelf: 'flex-start', marginBottom: -space[12] },
}));
