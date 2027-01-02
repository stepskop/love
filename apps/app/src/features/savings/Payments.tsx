import type { Edit, Month, Savings, SavingsMove } from '@love/core';
import type { RefObject } from 'react';
import { View } from 'react-native';

import { Amount, FoldingList, Icon, makeStyles, Press, Saved, size, space, Text, type SendAway } from '../../ui';
import { FormWindow, OverPage } from '../items/FormWindow';
import { CURRENCY, monthName } from '../items/items';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import { MoveFields } from './MoveFields';
import { describePayment, paymentName, paymentsOf, readPayment, toPaymentDraft, whyNotRemoved } from './payments';
import { currentPlan } from './savings';

interface PaymentListProps {
  savings: Savings;
  now: Month;
  /** The id of what was saved a moment ago. */
  saved?: string;
  sendAway: RefObject<SendAway | undefined>;
  onOpen(id: string): void;
  onClose(): void;
}

/** Each time that money was put in or taken out. */
export function PaymentList({ savings, now, saved, sendAway, onOpen, onClose }: PaymentListProps) {
  const styles = useStyles();
  const payments = paymentsOf(savings);
  return (
    <OverPage small title="Payments" sendAway={sendAway} onClose={onClose}>
      {payments.length === 0 && <Text color="inkMuted">There are no payments.</Text>}
      <FoldingList>
        {payments.map((payment) => (
          <Press key={payment.id} hover="line" role="button" onPress={() => onOpen(payment.id)} style={styles.item}>
            <View style={styles.names}>
              <Text type="bodyStrong" style={styles.name}>
                {monthName(payment.month)}
              </Text>
              {saved === payment.id && <Saved />}
              <Amount money={{ minor: payment.minor, currency: CURRENCY }} sign />
              <Icon name="forward" color="inkMuted" />
            </View>
            <Text type="small" color="inkMuted">
              {describePayment(payment)}
            </Text>
          </Press>
        ))}
      </FoldingList>
      {currentPlan(savings, now) && (
        <Text type="small" color="inkMuted">
          What is put in regularly is changed in the form of {savings.name}.
        </Text>
      )}
    </OverPage>
  );
}

interface PaymentFormProps {
  payment: SavingsMove;
  savings: Savings;
  year: number;
  now: Month;
  onSave(edits: Edit[]): Promise<void>;
  onRemove(name: string): Promise<void>;
  onClose(): void;
}

/** For a mistake in one of them. */
export function PaymentForm({ payment, savings, year, now, onSave, onRemove, onClose }: PaymentFormProps) {
  const { draft, unsaved, change } = useDraft(toPaymentDraft(payment));
  const { edits, problem, text } = readPayment(draft, payment, savings, now);
  const form = useSaving({ unsaved, save: edits && (async () => void (edits.length > 0 && (await onSave(edits)))), onClose });
  const name = paymentName(payment, now);
  const remove = async () => {
    const why = whyNotRemoved(payment, savings, now);
    if (why) throw new Error(why);
    await onRemove(name);
  };
  return (
    <FormWindow small title={name} form={form} remove="Remove this payment" onRemove={() => void form.remove(remove)}>
      <MoveFields amount={draft.amount} out={draft.out} month={draft.month} year={year} problem={problem} text={text} onChange={change} />
    </FormWindow>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  item: { gap: space[4], minHeight: size.touch, paddingVertical: space[14], borderBottomWidth: 1, borderBottomColor: colors.line },
  names: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  name: { flex: 1 },
}));
