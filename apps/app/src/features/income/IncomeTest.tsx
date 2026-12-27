import { formatAmount, formatMoney, parseMoney, type IncomeItem, type Money } from '@love/core';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Status } from '../../data/store';
import { useIncome } from './useIncome';

const BLOCKED = 'Love is open in another tab that isn’t answering. Close that tab to continue here.';

/** A plain page that proves storage and sync. The real Income screen replaces it. */
export function IncomeTest() {
  const { income, error, blocked, add, edit, setDeleted, sync } = useIncome();
  const [adding, setAdding] = useState(false);

  if (error) return <Message text={error} />;
  if (!income) return <Message text={blocked ? BLOCKED : 'Opening your data…'} />;

  const current = income.items.filter((item) => !item.deleted);
  const deleted = income.items.filter((item) => item.deleted);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title} role="heading">
        Income
      </Text>
      <Text testID="status" role="status">
        {blocked ? BLOCKED : describe(income.status)}
      </Text>
      <Button label="Sync now" onPress={() => void sync()} />

      {/* Above the list, so that items arriving from other devices can't move it during a click. */}
      {adding ? (
        <Form
          onCancel={() => setAdding(false)}
          onSave={async (name, amount) => {
            await add(name, amount);
            setAdding(false);
          }}
        />
      ) : (
        <Button label="Add income" onPress={() => setAdding(true)} />
      )}

      {current.map((item) => (
        <Item key={item.id} item={item} onSave={(fields) => edit(item.id, fields)} onDelete={() => setDeleted(item.id, true)} />
      ))}
      {current.length === 0 && <Text>No income yet.</Text>}

      {deleted.map((item) => (
        <View key={item.id} style={styles.item} testID="deleted-item">
          <Text>{item.name} (deleted)</Text>
          <Button label="Restore" onPress={() => void setDeleted(item.id, false)} />
        </View>
      ))}
    </ScrollView>
  );
}

interface ItemProps {
  item: IncomeItem;
  onSave(fields: { name?: string; amount?: Money }): Promise<void>;
  onDelete(): Promise<void>;
}

function Item({ item, onSave, onDelete }: ItemProps) {
  // The values when editing started. Only what the user changed after that is saved, so an edit to
  // the name can't undo an amount that arrived from another device in the meantime.
  const [before, setBefore] = useState<IncomeItem>();

  if (before) {
    return (
      <Form
        name={before.name}
        amount={before.amount}
        onCancel={() => setBefore(undefined)}
        onSave={async (name, amount) => {
          await onSave({
            ...(name !== before.name && { name }),
            ...(amount.minor !== before.amount?.minor && { amount }),
          });
          setBefore(undefined);
        }}
      />
    );
  }
  return (
    <View style={styles.item} testID="item">
      <Text style={styles.name}>{item.name}</Text>
      <Text>{item.amount ? formatMoney(item.amount) : 'No amount'}</Text>
      {item.olderNames.length > 0 && <Text>Earlier names: {item.olderNames.join(', ')}</Text>}
      {item.olderAmounts.length > 0 && <Text>Earlier amounts: {item.olderAmounts.map(formatMoney).join(', ')}</Text>}
      <View style={styles.row}>
        <Button label="Edit" onPress={() => setBefore(item)} />
        <Button label="Delete" onPress={() => void onDelete()} />
      </View>
    </View>
  );
}

interface FormProps {
  name?: string;
  amount?: Money;
  onSave(name: string, amount: Money): Promise<void>;
  onCancel(): void;
}

function Form({ name: firstName = '', amount: firstAmount, onSave, onCancel }: FormProps) {
  const [name, setName] = useState(firstName);
  const [amount, setAmount] = useState(firstAmount ? formatAmount(firstAmount) : '');
  const [problem, setProblem] = useState<string>();

  const save = async () => {
    const money = parseMoney(amount, firstAmount?.currency ?? 'CZK');
    if (!name.trim()) return setProblem('Enter a name');
    if (!money) return setProblem('Enter the amount as a number, such as 72 369,50');
    try {
      await onSave(name.trim(), money);
    } catch {
      setProblem('This was not saved. Try again.');
    }
  };

  return (
    <View style={styles.item}>
      <Text nativeID="name-label">Name</Text>
      <TextInput style={styles.field} value={name} onChangeText={setName} aria-label="Name" aria-labelledby="name-label" />
      <Text nativeID="amount-label">Amount, Kč</Text>
      <TextInput
        style={styles.field}
        value={amount}
        onChangeText={setAmount}
        inputMode="decimal"
        aria-label="Amount, Kč"
        aria-labelledby="amount-label"
      />
      {problem && <Text role="alert">{problem}</Text>}
      <View style={styles.row}>
        <Button label="Save" onPress={() => void save()} />
        <Button label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

function Button({ label, onPress }: { label: string; onPress(): void }) {
  return (
    <Pressable role="button" onPress={onPress} style={styles.button}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={styles.page}>
      <Text role="status">{text}</Text>
    </View>
  );
}

function describe(status: Status): string {
  switch (status.kind) {
    case 'saved':
      return 'Saved on this device';
    case 'waiting':
      return `Saved on this device. ${status.count} ${status.count === 1 ? 'change' : 'changes'} waiting to sync`;
    case 'synced':
      return 'Synced';
    case 'failed':
      return `Sync failed: ${status.message}. Your data is saved on this device.`;
  }
}

// Layout only. Colors, type and spacing come from the design tokens when the real screens are built.
const styles = StyleSheet.create({
  page: { padding: 16, paddingTop: 64, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '700' },
  item: { borderTopWidth: 1, paddingTop: 16, gap: 8 },
  name: { fontWeight: '600' },
  row: { flexDirection: 'row', gap: 24 },
  field: { borderWidth: 1, minHeight: 44, paddingHorizontal: 12, fontSize: 16 },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  buttonText: { fontWeight: '600', textDecorationLine: 'underline' },
});
