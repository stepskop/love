import type { Invoice } from '@love/connections';
import { addMonths } from '@love/core';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { today } from '../../data/today';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { momentOf } from '../account/days';
import { ConnectFakturoid } from '../apps/ConnectFakturoid';
import { nameOf } from '../items/items';
import { Page } from '../navigation/Page';
import { InvoiceList } from './InvoiceList';
import { totalsOf } from './invoices';
import { useInvoices } from './InvoicesProvider';
import { RequestsBar, SumCard, SumPart } from './SumCards';

/** The invoices from Fakturoid. */
export function InvoicesPage() {
  const styles = useStyles();
  const { wide } = useTheme();
  const { loaded, error, cannotConnect, connected, data, issued, open } = useInvoices();
  const { refreshing, problem, refresh } = useApps();
  if (!loaded || !data) {
    return (
      <Page title="Invoices">
        <Text role="status">{error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  if (!connected) return <NotConnected cannot={cannotConnect} />;

  const { data: invoicing, refreshedAt, requests } = connected;
  const { invoices, clients, cannotIssue } = invoicing;
  const day = today();
  const month = day.slice(0, 7);
  const { waiting, overdue } = totalsOf(invoices, day);
  const busy = refreshing === 'fakturoid';
  const updated = momentOf(refreshedAt, Date.now());
  const cannot = cannotIssue ?? (clients.length === 0 ? 'Add a client in Fakturoid first, then press Refresh. Then you can issue invoices here.' : undefined);
  const refreshButton = <Button label={busy ? 'Refreshing…' : 'Refresh'} disabled={busy} onPress={() => void refresh('fakturoid')} />;
  const newButton = cannot === undefined && <Button label="New invoice" look="main" wide={!wide} onPress={open} />;
  const messages = (
    <>
      {problem?.service === 'fakturoid' && (
        <Text role="alert" color="loss">
          {problem.message}
        </Text>
      )}
      {issued && <Issued invoice={issued} />}
      {cannot !== undefined && <Text color="inkSoft">{cannot}</Text>}
    </>
  );
  const requestsBar = <RequestsBar used={requests} most={data.mostRequests} month={nameOf(month)} />;
  if (!wide) {
    return (
      <Page title="Invoices" beside={refreshButton}>
        {messages}
        <Card>
          <View style={styles.sums}>
            <SumPart name="Waiting" total={waiting} />
            <SumPart name="Overdue" total={overdue} late={overdue.any} />
          </View>
          <View style={styles.requests}>
            {requestsBar}
            <Text type="small" color="inkMuted">
              Updated {updated}
            </Text>
          </View>
        </Card>
        {newButton}
        <InvoiceList invoices={invoices} items={data.items} today={day} />
      </Page>
    );
  }
  return (
    <Page
      title="Invoices"
      beside={
        <View style={styles.beside}>
          <Text color="inkMuted">Fakturoid, updated {updated}</Text>
          {refreshButton}
          {newButton}
        </View>
      }
    >
      {messages}
      <View style={styles.cards}>
        <SumCard name="Waiting for payment" total={waiting} />
        <SumCard name="Overdue" total={overdue} late={overdue.any} />
        <Card tall>
          {requestsBar}
          <Text type="small" color="inkMuted">
            Counted by this app, resets 1 {nameOf(addMonths(month, 1))}
          </Text>
        </Card>
      </View>
      <InvoiceList invoices={invoices} items={data.items} today={day} />
    </Page>
  );
}

/** After issuing. Fakturoid doesn't email it by itself, and people could think that it did. */
function Issued({ invoice: { number, client, url } }: { invoice: Invoice }) {
  const styles = useStyles();
  return (
    <View role="status" style={styles.issued}>
      <Text>
        Invoice {number} is issued. Love doesn’t send it to {client}, you can do that in Fakturoid.
      </Text>
      {url !== undefined && <Button label="Open in Fakturoid" look="text" onPress={() => void Linking.openURL(url)} />}
    </View>
  );
}

function NotConnected({ cannot }: { cannot?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Page title="Invoices">
      <Card title="See your invoices from Fakturoid">
        <Text color="inkSoft">What is waiting, what is late, and new invoices filled in from your incomes. Love issues one only when you confirm it.</Text>
        {cannot === undefined ? <Button label="Connect Fakturoid" look="main" onPress={() => setOpen(true)} /> : <Text>{cannot}</Text>}
      </Card>
      {open && <ConnectFakturoid onClose={() => setOpen(false)} />}
    </Page>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  beside: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[16] },
  cards: { flexDirection: 'row', alignItems: 'stretch', gap: space[20] },
  sums: { flexDirection: 'row', gap: space[12] },
  requests: { gap: space[8], borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space[14] },
  issued: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space[16] },
}));
