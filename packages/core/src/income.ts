import { buildItems, type Change } from './change';
import { isMoney, type Money } from './money';

export const INCOME = 'income_rule';

/** The part of an income item that the sync test needs. */
export interface IncomeItem {
  id: string;
  name: string;
  amount: Money | undefined;
  deleted: boolean;
  /** Values that were replaced, newest first. */
  olderNames: string[];
  olderAmounts: Money[];
}

/** Values come from other devices, possibly on another app version, so wrong shapes are ignored. */
export function incomeItems(changes: Change[]): IncomeItem[] {
  return buildItems(changes, INCOME).map(({ id, deleted, fields }) => {
    const [name = '', ...olderNames] = (fields.name ?? []).map((c) => c.value).filter((v) => typeof v === 'string');
    const [amount, ...olderAmounts] = (fields.amount ?? []).map((c) => c.value).filter(isMoney);
    return { id, name, amount, deleted, olderNames, olderAmounts };
  });
}
