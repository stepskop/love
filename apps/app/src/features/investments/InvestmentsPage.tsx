import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { connectedTo, useApps, useKeptFresh, useKeptReturns } from '../../data/AppsProvider';
import { useData } from '../../data/StoreProvider';
import { today } from '../../data/today';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { momentOf } from '../account/days';
import { ConnectTrading212 } from '../apps/ConnectTrading212';
import { nameOf } from '../items/items';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import { AutoInvestCards } from './AutoInvest';
import { readAutoInvest, worthIn } from './investments';
import { DistributionCard, ValueCard } from './PortfolioCards';
import { calculatedIn, missingFrom } from './returns';

/** The portfolio from Trading 212, in the currency of the account, and the invest plan, which doesn't need it. */
export function InvestmentsPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  const { now, error, refreshing, problem, refresh, refreshReturns } = useApps();
  const connected = connectedTo('trading212', now);
  const { data, error: unread } = useData(readAutoInvest);
  const plan = data?.plan && (!connected || worthIn(connected.data, data.plan.currency) !== undefined) ? data.plan : undefined;
  const instruments = plan && { currency: plan.currency, symbols: calculatedIn(plan) };
  // It has to know the plan first, to get its returns too.
  const shown = useIsFocused();
  const missing = instruments !== undefined && missingFrom(now?.returns, instruments.symbols, instruments.currency).length > 0;
  useKeptReturns(shown && now !== undefined && !connected, instruments, missing);
  useKeptFresh('trading212', shown && (data !== undefined || unread !== undefined), instruments);
  if (!now) {
    return (
      <Page title="Investments">
        <Waiting error={error} />
      </Page>
    );
  }
  if (!connected) {
    const asking = refreshing !== undefined;
    const button = instruments && missing && <Button label={asking ? 'Refreshing…' : 'Refresh'} disabled={asking} onPress={() => void refreshReturns(instruments)} />;
    return (
      <Page title="Investments" beside={wide && button}>
        <AutoInvestCards refresh={!wide && button} />
        <NotConnected cannot={now.cannotConnect} />
      </Page>
    );
  }

  const { data: portfolio, refreshedAt, requests, lastRequests } = connected;
  const busy = refreshing === 'trading212';
  const moment = momentOf(refreshedAt, Date.now());
  const used = `${requests} ${requests === 1 ? 'request' : 'requests'} in ${nameOf(today().slice(0, 7))}`;
  const button = <Button label={busy ? 'Refreshing…' : 'Refresh'} disabled={busy} onPress={() => void refresh('trading212', instruments)} />;
  const failed = problem?.service === 'trading212' && (
    <Text role="alert" color="loss">
      {problem.message}
    </Text>
  );
  if (!wide) {
    return (
      <Page title="Investments">
        {failed}
        <ValueCard
          portfolio={portfolio}
          footer={
            <View style={styles.footer}>
              <View style={styles.fill}>
                <Text type="small" color="inkMuted">{`Updated ${moment}`}</Text>
                <Text type="small" color="inkMuted">
                  {used}
                </Text>
              </View>
              {button}
            </View>
          }
        />
        <DistributionCard portfolio={portfolio} />
        <AutoInvestCards portfolio={portfolio} />
      </Page>
    );
  }
  return (
    <Page
      title="Investments"
      beside={
        <View style={styles.beside}>
          <View style={styles.about}>
            <Text color="inkMuted">{`Trading 212, ${portfolio.currency} account, updated ${moment}`}</Text>
            <Text color="inkMuted">{`${used}, ${lastRequests} in the last refresh`}</Text>
          </View>
          {button}
        </View>
      }
    >
      {failed}
      <View style={styles.row}>
        <View style={styles.side}>
          <ValueCard portfolio={portfolio} />
        </View>
        <View style={styles.fill}>
          <DistributionCard portfolio={portfolio} />
        </View>
      </View>
      <AutoInvestCards portfolio={portfolio} />
    </Page>
  );
}

function NotConnected({ cannot }: { cannot?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card title="See your Trading 212 portfolio">
        <Text color="inkSoft">What it is worth, what it earned, and how it is divided. Love only reads it, and never buys or sells.</Text>
        {cannot === undefined ? <Button label="Connect Trading 212" onPress={() => setOpen(true)} /> : <Text>{cannot}</Text>}
      </Card>
      {open && <ConnectTrading212 onClose={() => setOpen(false)} />}
    </>
  );
}

const useStyles = makeStyles(() => ({
  beside: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  about: { alignItems: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space[20] },
  side: { width: 340 },
  fill: { flex: 1 },
}));
