import { Press, PressText } from './Press';
import { makeStyles } from './theme';
import { radius, size, space } from './tokens';

/** A name to insert into the formula above it. */
export function FormulaChip({ name, onPress }: { name: string; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" aria-label={`Insert ${name}`} onPress={onPress} style={styles.chip}>
      {(hovered) => (
        <PressText hovered={hovered} type="formula">
          {name}
        </PressText>
      )}
    </Press>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  chip: {
    minHeight: size.touch,
    minWidth: size.touch,
    paddingHorizontal: space[12],
    borderRadius: radius.chip,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.accentTint,
  },
}));
