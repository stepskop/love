import type { Invoice } from '@love/connections';
import { formatMoney, type IsoDate } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, FilterPills, ListRow, makeStyles, Saved, space, Text, useTheme } from '../../ui';
import { shortDate } from '../items/dates';
import { useFormsContext } from '../items/FormsProvider';
import { filtered, statusOf, toBankOf, type Filter, type IssuedItems } from './invoices';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
];
const NOTHING: Record<Filter, string> = {
  all: 'There are no invoices in Fakturoid yet.',
  unpaid: 'Everything is paid.',
  overdue: 'Nothing is late.',
  paid: 'No invoice is paid yet.',
};
/** After years there can be hundreds. */
const AT_ONCE = 30;

interface ListProps {
  invoices: readonly Invoice[];
  items: IssuedItems;
  today: IsoDate;
}

export function InvoiceList({ invoices, items, today }: ListProps) {
  const { wide } = useTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const [most, setMost] = useState(AT_ONCE);
  const all = filtered(invoices, filter, today);
  const shown = all.slice(0, most);
  const Layout = wide ? Table : Rows;
  return (
    <Card>
      <FilterPills
        label="Show"
        value={filter}
        options={FILTERS}
        onChange={(next) => {
          setFilter(next);
          setMost(AT_ONCE);
        }}
      />
      {shown.length === 0 ? <Text color="inkMuted">{NOTHING[filter]}</Text> : <Layout invoices={shown} items={items} today={today} />}
      {all.length > shown.length && <Button label={`Show ${Math.min(AT_ONCE, all.length - shown.length)} more`} look="text" onPress={() => setMost(most + AT_ONCE)} />}
      {wide && shown.some((invoice) => !toBankOf(invoice, items)) && (
        <Text type="small" color="inkMuted">
          What reaches your bank is known only for invoices issued in Love.
        </Text>
      )}
    </Card>
  );
}

function Rows({ invoices, items, today }: ListProps) {
  const styles = useStyles();
  const { saved } = useFormsContext();
  return (
    <View>
      {invoices.map((invoice) => {
        const { id, client, number, dueOn, minor } = invoice;
        const toBank = toBankOf(invoice, items);
        const status = statusOf(invoice, today);
        return (
          <ListRow key={id} name={client} detail={`${number}, due ${shortDate(dueOn, Number(today.slice(0, 4)))}`} saved={saved === id}>
            <View style={styles.amounts}>
              <Text type="bodyStrong">{formatMoney(invoice)}</Text>
              {toBank && toBank.minor !== minor && (
                <Text type="small" color="inkMuted">
                  {formatMoney(toBank)} to bank
                </Text>
              )}
              <Text type="small" strong color={status.color}>
                {status.text}
              </Text>
            </View>
          </ListRow>
        );
      })}
    </View>
  );
}

function Table({ invoices, items, today }: ListProps) {
  const styles = useStyles();
  const { saved } = useFormsContext();
  return (
    <View role="table" aria-label="Invoices">
      <View role="row" style={[styles.row, styles.head]}>
        {['Invoice', 'Due', 'On the invoice', 'Reaches bank', 'Status'].map((name, i) => (
          <View key={name} role="columnheader" style={[styles.cell, i === 0 && styles.name]}>
            <Text color="inkMuted">{name}</Text>
          </View>
        ))}
      </View>
      {invoices.map((invoice) => {
        const { id, client, number, dueOn } = invoice;
        const toBank = toBankOf(invoice, items);
        const status = statusOf(invoice, today);
        return (
          <View key={id} role="row" style={styles.row}>
            <View role="rowheader" style={[styles.cell, styles.name]}>
              <View style={styles.words}>
                <Text type="bodyStrong">{client}</Text>
                <Text type="small" color="inkMuted">
                  {number}
                </Text>
              </View>
              {saved === id && <Saved />}
            </View>
            <View role="cell" style={styles.cell}>
              <Text>{shortDate(dueOn, Number(today.slice(0, 4)))}</Text>
            </View>
            <View role="cell" style={styles.cell}>
              <Text>{formatMoney(invoice)}</Text>
            </View>
            <View role="cell" style={styles.cell}>
              <Text color={toBank ? 'ink' : 'inkMuted'} aria-label={toBank ? undefined : 'Not known'}>
                {toBank ? formatMoney(toBank) : '–'}
              </Text>
            </View>
            <View role="cell" style={styles.cell}>
              <Text type="bodyStrong" color={status.color}>
                {status.text}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[12], borderTopWidth: 1, borderColor: colors.line },
  head: { paddingTop: 0, borderTopWidth: 0 },
  cell: { flex: 1, alignItems: 'flex-end' },
  name: { flex: 1.8, flexDirection: 'row', alignItems: 'center', gap: space[12] },
  words: { flexShrink: 1 },
  amounts: { alignItems: 'flex-end' },
}));
