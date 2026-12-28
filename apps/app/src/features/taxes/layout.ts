import { makeStyles, space } from '../../ui';

/** Cards to compare on top, and under them the chosen one with its summary beside it. */
export const useLayout = makeStyles(({ wide }) => ({
  cards: { flexDirection: wide ? 'row' : 'column', flexWrap: wide ? 'wrap' : 'nowrap', gap: wide ? space[16] : space[12] },
  columns: wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] } : { gap: space[16] },
  main: wide ? { flex: 1, gap: space[20] } : { gap: space[16] },
  intro: { maxWidth: 760 },
  summary: { width: wide ? 360 : '100%' },
}));
