import { Icon, makeStyles, Press, radius, size, Turning } from '../../ui';

interface RefreshButtonProps {
  /** It turns until the answer is there. */
  busy: boolean;
  onPress(): void;
}

/** Only an icon, because how old the data is, or what is missing, is always written beside it. */
export function RefreshButton({ busy, onPress }: RefreshButtonProps) {
  const styles = useStyles();
  return (
    <Press hover="shade" role="button" aria-label={busy ? 'Refreshing…' : 'Refresh'} disabled={busy} onPress={onPress} style={[styles.button, busy && styles.disabled]}>
      <Turning on={busy}>
        <Icon name="refresh" />
      </Turning>
    </Press>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: { width: size.control, height: size.control, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.buttonQuiet },
  disabled: { opacity: 0.5 },
}));
