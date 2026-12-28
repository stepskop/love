import type { SpendingItem } from '@love/core';

import { Select } from '../../ui';
import { ItemForm, type FormProps } from '../items/ItemForm';
import { yearOfItem } from '../items/items';
import { Preview } from '../items/Preview';
import { GROUPS } from './spending';

export type SpendingFields = Omit<SpendingItem, 'id' | 'currency'>;

/** `group` is for a new item. Without it, the new item is one-time spending. */
export function SpendingForm({ group, ...props }: FormProps<SpendingFields> & { group?: string }) {
  const { item, year } = props;
  // One-time spending has a group too, which is used if it is made to repeat.
  const first = item?.group ?? group ?? 'Extras';
  return (
    <ItemForm
      {...props}
      repeats={['monthly', 'yearly', 'custom', 'once']}
      start={group === undefined ? 'once' : 'monthly'}
      addChange="Add a change, such as a higher price"
      more={{ group: first }}
    >
      {({ group }, change, { fields, repeats }) => (
        <>
          {repeats !== 'once' && (
            <Select label="Group" value={group} options={[...new Set([...GROUPS, first])].map((name) => ({ value: name, label: name }))} onChange={(group) => change({ group })} />
          )}
          {fields && repeats !== 'once' && <Preview title={`${year} preview`} year={year} amounts={yearOfItem(fields, year)} />}
        </>
      )}
    </ItemForm>
  );
}
