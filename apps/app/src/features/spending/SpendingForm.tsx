import { isOneTime, yearOf, type Month, type SpendingItem } from '@love/core';

import { Select } from '../../ui';
import type { Draft } from '../items/draft';
import { ItemForm, type FormProps } from '../items/ItemForm';
import { yearOfItem } from '../items/items';
import { Preview } from '../items/Preview';
import { GROUPS } from './spending';

export type SpendingFields = Omit<SpendingItem, 'id' | 'currency'>;

interface SpendingFormProps extends Omit<FormProps<SpendingFields>, 'title'> {
  /** For something new. Without it, it is a one-time expense. */
  group?: string;
  /** The first choice for a new one-time expense. */
  month?: Month;
  /** Only for one-time expenses, so the category can't be changed. */
  onlyOneTime?: boolean;
}

export function SpendingForm({ group, onlyOneTime, ...props }: SpendingFormProps) {
  const { item, year } = props;
  // One-time expenses have a group too, which is used if they are made regular.
  const first = item?.group ?? group ?? 'Extras';
  return (
    <ItemForm
      {...props}
      title={item?.name ?? newTitle}
      oneTime={item ? isOneTime(item) : group === undefined}
      fixed={onlyOneTime}
      repeats={['monthly', 'yearly', 'custom']}
      addChange="Add a change, such as a higher price"
      addEnd="Set an end, such as when you cancel it"
      more={{ group: first }}
    >
      {({ group }, change, { fields, repeats, oneTime }) => {
        // Of the year it starts in, when nothing is paid in the planned one.
        const start = fields && fields.schedule.kind !== 'once' ? yearOf(fields.schedule.from) : year;
        const shown = fields && yearOfItem(fields, year).every((minor) => minor === 0) ? start : year;
        return (
          <>
            {!oneTime && <Select label="Group" value={group} options={[...new Set([...GROUPS, first])].map((name) => ({ value: name, label: name }))} onChange={(group) => change({ group })} />}
            {fields && repeats !== 'once' && <Preview title={`${shown} preview`} year={shown} amounts={yearOfItem(fields, shown)} />}
          </>
        );
      }}
    </ItemForm>
  );
}

const newTitle = ({ oneTime }: Draft) => (oneTime ? 'New one-time expense' : 'New regular expense');
