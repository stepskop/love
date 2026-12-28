import { formatAmount, formatMoney, parseMoney, type Money, type OlderValue } from '@love/core';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Status } from '../../data/store';
import { messageOf, useIncome, type IncomeFields, type IncomeItem } from './useIncome';

/** A plain page that proves storage and sync. The real Income screen replaces it. */
export function IncomeTest() {
  const { income, error, problem, newId, add, edit, setDeleted, history, sync } = useIncome();
  // The id is made when the form opens. If a save fails and is tried again, it is still one item.
  const [adding, setAdding] = useState<string>();

  if (!income) return <Message text={error ?? 'Opening your data…'} />;

  const { items, deleted } = income;
  const top = (
    <View style={styles.section}>
      <Text style={styles.title} role="heading">
        Income
      </Text>
      <Text testID="status" role="status">
        {describe(income.status)}
      </Text>
      {problem && <Text role="alert">{problem}</Text>}
      <Button label="Sync now" onPress={() => void sync()} />

      {/* Above the list, so that items arriving from other devices can't move it during a click. */}
      {adding ? (
        <Form
          onCancel={() => setAdding(undefined)}
          onSave={async (name, amount) => {
            await add(adding, { name, amount });
            setAdding(undefined);
          }}
        />
      ) : (
        <Button label="Add income" onPress={() => setAdding(newId())} />
      )}
    </View>
  );
  // FlatList draws only the rows near the screen. Drawing every row after each batch of a large
  // first sync took longer than the sync itself.
  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.page}
      data={[...items.map((item) => ({ item, isDeleted: false })), ...deleted.map((item) => ({ item, isDeleted: true }))]}
      keyExtractor={({ item }) => item.id}
      ListHeaderComponent={top}
      ListEmptyComponent={<Text>No income yet.</Text>}
      renderItem={({ item: { item, isDeleted } }) =>
        isDeleted ? (
          <View style={styles.item} testID="deleted-item">
            <Text>{item.name} (deleted)</Text>
            <Button label="Restore" onPress={() => void setDeleted(item.id, false)} />
          </View>
        ) : (
          <Item
            item={item}
            loadOlder={history}
            onSave={(fields) => edit(item.id, fields)}
            onDelete={() => setDeleted(item.id, true)}
          />
        )
      }
    />
  );
}

interface ItemProps {
  item: IncomeItem;
  loadOlder(id: string): Promise<OlderValue<'income_rule'>[]>;
  onSave(fields: Partial<IncomeFields>): Promise<void>;
  onDelete(): Promise<void>;
}

function Item({ item, loadOlder, onSave, onDelete }: ItemProps) {
  // The values when editing started. Only what the user changed after that is saved, so an edit to
  // the name can't undo an amount that arrived from another device in the meantime.
  const [before, setBefore] = useState<IncomeItem>();
  const [showOlder, setShowOlder] = useState(false);
  const [older, setOlder] = useState<OlderValue<'income_rule'>[]>([]);

  // Every change gives a new item object, so the earlier values stay current while they are shown.
  useEffect(() => {
    if (!showOlder) return;
    let current = true;
    loadOlder(item.id).then(
      (values) => current && setOlder(values),
      (reason) => console.error('The earlier values could not be read', reason),
    );
    return () => {
      current = false;
    };
    // loadOlder is new on every render, but always does the same.
  }, [showOlder, item]);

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
  const names = older.flatMap((value) => (value.field === 'name' ? [value.value] : []));
  const amounts = older.flatMap((value) => (value.field === 'amount' ? [formatMoney(value.value)] : []));
  return (
    <View style={styles.item} testID="item">
      <Text style={styles.name}>{item.name}</Text>
      <Text>{item.amount ? formatMoney(item.amount) : 'No amount'}</Text>
      {showOlder && older.length === 0 && <Text>No earlier values.</Text>}
      {showOlder && names.length > 0 && <Text>Earlier names: {names.join(', ')}</Text>}
      {showOlder && amounts.length > 0 && <Text>Earlier amounts: {amounts.join(', ')}</Text>}
      <View style={styles.row}>
        <Button label="Edit" onPress={() => setBefore(item)} />
        <Button label="Delete" onPress={() => void onDelete()} />
        <Button label={showOlder ? 'Hide earlier values' : 'Show earlier values'} onPress={() => setShowOlder(!showOlder)} />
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
    } catch (error) {
      setProblem(`This was not saved. ${messageOf(error)}`);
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
    case 'online':
      return 'Everything is saved';
    case 'offline':
      return `${status.message} Changes can’t be saved until it is back.`;
  }
}

// Layout only. Colors, type and spacing come from the design tokens when the real screens are built.
const styles = StyleSheet.create({
  page: { padding: 16, paddingTop: 64, gap: 16, width: '100%', maxWidth: 480, alignSelf: 'center' },
  list: { flex: 1 },
  section: { gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  item: { borderTopWidth: 1, paddingTop: 16, gap: 8 },
  name: { fontWeight: '600' },
  row: { flexDirection: 'row', gap: 24 },
  field: { borderWidth: 1, minHeight: 44, paddingHorizontal: 12, fontSize: 16 },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  buttonText: { fontWeight: '600', textDecorationLine: 'underline' },
});
