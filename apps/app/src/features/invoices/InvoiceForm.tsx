import type { Invoicing } from '@love/connections';
import { formatMoney } from '@love/core';
import { Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { today } from '../../data/today';
import { Button, Checkbox, DateField, Field, Icon, makeStyles, Press, radius, Select, size, space, Text, useTheme } from '../../ui';
import { shortDate } from '../items/dates';
import { useFormsContext } from '../items/FormsProvider';
import { FormWindow } from '../items/FormWindow';
import { CURRENCY } from '../items/items';
import { useForm } from '../items/useForms';
import { useSaving } from '../items/useSaving';
import { draftTotals, earlierInvoice, EMPTY_ITEM, itemsTitle, readInvoice, streamOf, withClient, withIssued, withStream, type DraftItem, type InvoiceDraft } from './invoices';
import { useInvoices } from './InvoicesProvider';
import type { InvoiceData } from './useInvoiceData';

/** Token and invoice. More only when the answer gets lost. */
const REQUESTS = 2;
/** Some invoices are issued with an older date. */
const EARLIEST = '2000-01-01';
const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

export function InvoiceFormPage() {
  const { loaded, connected, data, draft, setDraft, start, issueDraft } = useInvoices();
  const { showSaved } = useFormsContext();
  const { close, work, steady } = useForm('/invoices', 'new');
  // When the form was opened by its address. Not again after issuing, while it closes.
  const filled = useRef(false);
  if (draft) filled.current = true;
  useEffect(() => {
    if (!filled.current) start();
  }, [start]);
  if (!loaded || !data) return null;
  if (!connected || connected.data.cannotIssue !== undefined || connected.data.clients.length === 0) return <Redirect href="/invoices" />;
  return steady(
    draft && (
      <InvoiceForm
        draft={draft}
        onChange={setDraft}
        invoicing={connected.data}
        streams={data.streams}
        onIssue={work(async () => showSaved((await issueDraft()).id))}
        onClose={() => close()}
      />
    ),
  );
}

interface InvoiceFormProps extends Pick<InvoiceData, 'streams'> {
  draft: InvoiceDraft;
  onChange(draft: InvoiceDraft): void;
  invoicing: Invoicing;
  onIssue(): Promise<void>;
  onClose(): void;
}

function InvoiceForm({ draft, onChange, invoicing, streams, onIssue, onClose }: InvoiceFormProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { clients, invoices } = invoicing;
  const sources = { clients, streams };
  const [asking, setAsking] = useState(false);
  const { ready, problems } = readInvoice(draft, sources);
  // Nothing is lost by closing it, so nothing is asked.
  const form = useSaving({ unsaved: false, save: ready && onIssue, failed: '', onWrong: () => setAsking(false), onClose });
  const shown = form.tried ? problems : { items: [] };
  const { onInvoice, toBank } = draftTotals(draft);
  const client = clients.find(({ id }) => id === draft.clientId);
  const matched = client && streamOf({ id: '', name: client.name }, streams.map(({ clientId: _, ...stream }) => stream));
  const earlier = earlierInvoice(draft, invoices);

  /** Whatever changes, the question has to be asked again. */
  const change = (next: InvoiceDraft) => {
    setAsking(false);
    onChange(next);
  };
  const changeItems = (items: DraftItem[]) => change({ ...draft, items, ownItems: true });
  const changeItem = (index: number, part: Partial<DraftItem>) => changeItems(draft.items.map((item, i) => (i === index ? { ...item, ...part } : item)));
  const back = () => setAsking(false);

  const footer = !asking ? (
    // Shows the mistakes, or asks.
    <Button label="Issue in Fakturoid" look="main" wide disabled={form.busy} onPress={() => (ready ? setAsking(true) : void form.save())} />
  ) : (
    <>
      <Text type="bodyStrong" role="status">
        {form.busy ? `Issuing ${money(onInvoice)} to ${client?.name}…` : `Issue ${money(onInvoice)} to ${client?.name}? It gets a real invoice number and uses ${REQUESTS} requests.`}
      </Text>
      <View style={styles.answers}>
        <View style={styles.answer}>
          <Button label={form.busy ? 'Issuing…' : 'Issue invoice'} look="main" wide disabled={form.busy} onPress={form.save} />
        </View>
        <View style={styles.answer}>
          <Button label="Keep editing" wide disabled={form.busy} onPress={back} />
        </View>
      </View>
    </>
  );
  return (
    <FormWindow title="New invoice" form={{ ...form, leave: asking && !form.busy ? back : form.leave }} footer={footer}>
      <Select label="Client" value={draft.clientId} options={clients.map(({ id, name }) => ({ value: id, label: name }))} onChange={(clientId) => change(withClient(draft, clientId, sources))} error={shown.client} disabled={form.busy} />
      {/* Not when their names say it already. */}
      {streams.length > 0 && !matched && (
        <Select
          label="Fill in from"
          value={draft.streamId}
          options={[{ value: '', label: 'Nothing' }, ...streams.map(({ id, name }) => ({ value: id, label: name }))]}
          onChange={(streamId) => change(withStream(draft, streamId, sources))}
          hint="Which of your incomes this client pays. Love remembers it once you issue the invoice."
          disabled={form.busy}
        />
      )}
      <View style={styles.dates}>
        <View style={styles.date}>
          <DateField label="Issue date" min={EARLIEST} start={today()} value={draft.issued} onChange={(issued) => change(withIssued(draft, issued, sources))} error={shown.issued} disabled={form.busy} />
        </View>
        <View style={styles.date}>
          <DateField label="Due date" min={draft.issued || EARLIEST} start={draft.issued || today()} value={draft.due} onChange={(due) => change({ ...draft, due, ownDue: true })} error={shown.due} disabled={form.busy} />
        </View>
      </View>
      {earlier && (
        <Text role="status">
          {earlier.client} already has the invoice {earlier.number} from {shortDate(earlier.issuedOn, Number(today().slice(0, 4)))}, for {formatMoney(earlier)}.
        </Text>
      )}
      <View>
        <Text color="inkMuted">{itemsTitle(draft, sources, today())}</Text>
        {draft.items.map(({ name, amount, reachesBank }, i) => {
          const wrong = shown.items[i] ?? {};
          const which = name.trim() || `item ${i + 1}`;
          const amountOf = (
            <>
              <View style={styles.amount}>
                <Field hideLabel label={`Amount of ${which}, Kč`} kind="signed" align="right" value={amount} onChangeText={(amount) => changeItem(i, { amount })} error={wrong.amount} disabled={form.busy} />
              </View>
              <View style={styles.unit}>
                <Text>Kč</Text>
              </View>
            </>
          );
          const toBankOf = <Checkbox label="Reaches my bank" checked={reachesBank} onChange={(reachesBank) => changeItem(i, { reachesBank })} disabled={form.busy} />;
          return (
            <View key={i} role="group" aria-label={which} style={styles.item}>
              <View style={styles.line}>
                <View style={styles.name}>
                  <Field hideLabel label={`Item ${i + 1}`} value={name} onChangeText={(name) => changeItem(i, { name })} error={wrong.name} disabled={form.busy} />
                </View>
                {wide && amountOf}
                <View style={styles.remove}>
                  {draft.items.length > 1 && (
                    <Press hover="shade" role="button" aria-label={`Remove ${which}`} disabled={form.busy} onPress={() => changeItems(draft.items.filter((_, at) => at !== i))} style={styles.cross}>
                      <Icon name="close" color="inkMuted" />
                    </Press>
                  )}
                </View>
              </View>
              {wide ? (
                toBankOf
              ) : (
                <View style={styles.line}>
                  {amountOf}
                  <View style={styles.toBank}>{toBankOf}</View>
                </View>
              )}
            </View>
          );
        })}
        <Button label="Add item" look="text" disabled={form.busy} onPress={() => changeItems([...draft.items, EMPTY_ITEM])} />
      </View>
      <View style={styles.totals}>
        <View style={styles.total}>
          <Text type="subheading" role="none">
            On the invoice
          </Text>
          <Text type="subheading" role="none">
            {money(onInvoice)}
          </Text>
        </View>
        <View style={styles.total}>
          <Text>Reaches your bank</Text>
          <Text type="bodyStrong" color="profit">
            {money(toBank)}
          </Text>
        </View>
        {shown.total !== undefined && (
          <Text role="alert" color="loss">
            {shown.total}
          </Text>
        )}
      </View>
    </FormWindow>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  dates: { flexDirection: 'row', gap: space[12] },
  date: { flex: 1 },
  item: { gap: wide ? space[4] : space[8], paddingVertical: space[8], borderBottomWidth: 1, borderBottomColor: colors.line },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space[8] },
  name: { flex: 1 },
  toBank: { flex: 1, marginLeft: space[8] },
  amount: { width: 116 },
  unit: { height: size.control, justifyContent: 'center' },
  remove: { width: size.touch },
  cross: { height: size.control, alignItems: 'center', justifyContent: 'center', borderRadius: radius.field },
  totals: { gap: space[8] },
  total: { flexDirection: 'row', justifyContent: 'space-between', gap: space[16] },
  answers: { flexDirection: 'row', gap: space[12] },
  answer: { flex: 1 },
}));
