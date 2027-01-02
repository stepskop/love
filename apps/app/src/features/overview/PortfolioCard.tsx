import { formatMoney } from '@love/core';
import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { gainColor, inWhole, percentOf } from '../investments/investments';
import type { OverviewState } from './useOverview';

/** What the Trading 212 portfolio is worth, in the main currency once there is a rate. */
export function PortfolioCard({ portfolio, data }: OverviewState) {
  const { leave } = useFormsContext();
  const { wide } = useTheme();
  if (!portfolio) return null;
  const { currency, value, gain, rate } = portfolio;
  const inMain = (minor: number) => (rate ? inWhole(minor * rate.perUnit, CURRENCY) : inWhole(minor, currency));
  const percent = gain === undefined ? undefined : percentOf(gain, value - gain);
  const about = [
    ...(rate ? [`${formatMoney(inWhole(value, currency))} at ${rate.perUnit.toFixed(2)} Kč per ${currency}.`] : []),
    ...(data.autoInvest ? [`${formatMoney({ minor: data.autoInvest.monthly, currency: data.autoInvest.currency })} invested every month${data.autoInvest.overrides?.length ? ', unless overridden' : ''}.`] : []),
  ];
  return (
    <Card title="Trading 212 portfolio" quiet tall={wide}>
      <View>
        <Text type="amount" role="none">
          {formatMoney(inMain(value))}
        </Text>
        {gain !== undefined && (
          <Text type="bodyStrong" color={gainColor(gain)}>
            {formatMoney(inMain(gain), { sign: true })}
            {percent !== undefined && ` (${percent})`} total return
          </Text>
        )}
      </View>
      {about.length > 0 && <Text color="inkMuted">{about.join(' ')}</Text>}
      <Button label="View investments" look="text" onPress={() => leave(() => router.navigate('/investments'))} />
    </Card>
  );
}
