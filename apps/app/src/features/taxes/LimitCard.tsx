import { formatMoney } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, makeStyles, Progress, space, Text } from '../../ui';
import { useFormsContext } from '../items/FormsProvider';
import { CURRENCY } from '../items/items';
import { attempt, type PlanData } from '../plan/plan';
import { yearOfTaxes } from './taxes';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** How much can still be earned this year. Nothing when the taxes in use have no limit. */
export function LimitCard({ data, year }: { data: PlanData; year: number }) {
  const styles = useStyles();
  const { leave } = useFormsContext();
  // When taxes can't be calculated, their own page and the Overview say why.
  const { limit, leftToLimit = 0, income = 0, postponed = 0 } = attempt(() => yearOfTaxes(data, year)).result?.last ?? {};
  if (limit === undefined) return null;
  return (
    <Card>
      <View style={styles.top}>
        <Text type="subheading" aria-level={2}>
          Yearly income limit
        </Text>
        <Text type="heading" role="none" color={leftToLimit < 0 ? 'loss' : 'ink'}>
          {money(Math.abs(leftToLimit))} {leftToLimit < 0 ? 'over' : 'left'}
        </Text>
      </View>
      <Progress label="Yearly income limit" value={limit > 0 ? income / limit : 2} />
      <Text color="inkMuted">
        {money(income)} of {money(limit)} in {year}
        {postponed > 0 ? `, with ${money(postponed)} postponed` : ''}.
      </Text>
      <Button label={postponed > 0 ? 'Review postponed income' : 'Postpone income'} look="text" onPress={() => leave(() => router.navigate('/taxes'))} />
    </Card>
  );
}

const useStyles = makeStyles(() => ({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[16] },
}));
