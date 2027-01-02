import { View } from 'react-native';

import { makeStyles, space } from '../../ui';
import { Page } from '../navigation/Page';
import { useProblemNotice } from '../notice/NoticeProvider';
import { Waiting } from '../opening/Opening';
import { MonthsCard } from './MonthsCard';
import { PlanPart } from './PlanPart';
import { SharesCard } from './SharesCard';
import { useSpendingPage } from './useSpendingPage';

/** The months with the one-time expenses on top, and the plan of regular ones under them. The same on all widths, only the cards are beside each other on a wide one. */
export function SpendingPage() {
  const page = useSpendingPage();
  useProblemNotice(page.loaded ? page.error : undefined);
  const styles = useStyles();
  return (
    <Page title="Expenses">
      {page.loaded ? (
        <>
          <View style={styles.top}>
            <View style={styles.months}>
              <MonthsCard {...page} />
            </View>
            <View style={styles.shares}>
              <SharesCard {...page} />
            </View>
          </View>
          <PlanPart {...page} />
        </>
      ) : (
        <Waiting error={page.error} />
      )}
    </Page>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] } : { gap: space[16] },
  // Two thirds and one third, so that the edges are those of the groups under them.
  months: wide ? { flexGrow: 2, flexShrink: 1, flexBasis: space[20], minWidth: 0 } : {},
  shares: wide ? { flex: 1, minWidth: 0 } : {},
}));
