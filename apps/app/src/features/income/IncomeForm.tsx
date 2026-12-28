import type { IncomeItem } from '@love/core';

import { Checkbox } from '../../ui';
import { FormCard } from '../items/FormCard';
import { ItemForm, type FormProps } from '../items/ItemForm';
import { yearOfItem } from '../items/items';
import { Preview } from '../items/Preview';

export type IncomeFields = Omit<IncomeItem, 'id'>;

/** `paidAfter` is of the stream. */
export function IncomeForm({ paidAfter, ...props }: FormProps<IncomeFields> & { paidAfter: number }) {
  const { item, year } = props;
  return (
    <FormCard>
      <ItemForm
        {...props}
        paidAfter={paidAfter}
        repeats={['monthly', 'quarterly', 'custom', 'once']}
        signed="Start with a minus for a deduction."
        addChange="Add a change, such as a raise"
        more={{ reachesBank: item?.reachesBank ?? true }}
      >
        {({ reachesBank }, change, { fields }) => (
          <>
            <Checkbox
              label="Reaches my bank account"
              explanation="Turn off for items that are only on the invoice, like office rental."
              checked={reachesBank}
              onChange={(reachesBank) => change({ reachesBank })}
            />
            {fields && <Preview title={paidAfter > 0 ? `Invoiced in ${year}` : `${year} preview`} year={year} amounts={yearOfItem(fields, year)} />}
            {fields && paidAfter > 0 && reachesBank && <Preview title={`In the bank in ${year}`} year={year} amounts={yearOfItem(fields, year, paidAfter)} />}
          </>
        )}
      </ItemForm>
    </FormCard>
  );
}
