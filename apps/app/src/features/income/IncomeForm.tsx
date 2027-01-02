import { addMonths, yearOf, type IncomeItem } from '@love/core';

import { Checkbox, Select } from '../../ui';
import { ItemForm, type FormProps } from '../items/ItemForm';
import { yearOfItem } from '../items/items';
import { Preview } from '../items/Preview';

export type IncomeFields = Omit<IncomeItem, 'id'>;

interface IncomeFormProps extends FormProps<IncomeFields>, Pick<Parameters<typeof ItemForm>[0], 'first' | 'month'> {
  /** Of the stream. */
  paidAfter: number;
  /** For something new that isn't added to one stream. */
  payer?: { id: string; all: { id: string; name: string }[]; onChange(id: string): void };
}

export function IncomeForm({ paidAfter, payer, ...props }: IncomeFormProps) {
  const { item, year } = props;
  /** Something that comes once can be in a year that the page isn't for. */
  const shown = ({ schedule }: Pick<IncomeItem, 'schedule'>, later = 0) => (schedule.kind === 'once' ? yearOf(addMonths(schedule.month, later)) : year);
  return (
    <ItemForm
      {...props}
      paidAfter={paidAfter}
      top={payer && <Select label="Paid by" value={payer.id} options={payer.all.map(({ id, name }) => ({ value: id, label: name }))} onChange={payer.onChange} />}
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
          {fields && <Preview title={paidAfter > 0 ? `Invoiced in ${shown(fields)}` : `${shown(fields)} preview`} year={shown(fields)} amounts={yearOfItem(fields, shown(fields))} />}
          {fields && paidAfter > 0 && reachesBank && (
            <Preview title={`In the bank in ${shown(fields, paidAfter)}`} year={shown(fields, paidAfter)} amounts={yearOfItem(fields, shown(fields, paidAfter), paidAfter)} />
          )}
        </>
      )}
    </ItemForm>
  );
}
