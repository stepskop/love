import { View } from 'react-native';

import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Page } from '../navigation/Page';
import { useProblemNotice } from '../notice/NoticeProvider';
import { Waiting } from '../opening/Opening';
import { LimitCard } from '../taxes/LimitCard';
import { MonthsCard } from './MonthsCard';
import { PayersCard } from './PayersCard';
import { PlanPart } from './PlanPart';
import { useIncomePage } from './useIncomePage';

/** The months with the one-time income on top, and the plan of regular income under them, as on Expenses. */
export function IncomePage() {
  const page = useIncomePage();
  const styles = useStyles();
  const { wide } = useTheme();
  const loaded = page.plan !== undefined;
  useProblemNotice(loaded ? page.error : undefined);
  const add = <Button label="New income" look="main" wide={!wide} onPress={() => page.onOpen({ what: 'stream' })} />;
  return (
    <Page title="Incomes" beside={wide && loaded && add}>
      {loaded ? (
        <>
          {page.empty ? (
            <Card title="Who pays you?">
              <Text color="inkSoft">Add an income for each client or job. Then add what they pay you, such as monthly pay, a bonus or a deduction.</Text>
            </Card>
          ) : (
            <>
              <View style={styles.top}>
                <View style={styles.months}>
                  <MonthsCard {...page} />
                </View>
                <View style={styles.payers}>
                  <PayersCard {...page} />
                </View>
              </View>
              <PlanPart {...page} />
              <LimitCard data={page.plan!} year={page.year} />
            </>
          )}
          {!wide && add}
        </>
      ) : (
        <Waiting error={page.error} />
      )}
    </Page>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] } : { gap: space[16] },
  // Two thirds and one third, as on Expenses.
  months: wide ? { flexGrow: 2, flexShrink: 1, flexBasis: space[20], minWidth: 0 } : {},
  payers: wide ? { flex: 1, minWidth: 0 } : {},
}));
