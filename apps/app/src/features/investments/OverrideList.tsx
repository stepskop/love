import type { AutoInvest, Month, Override } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Amount, Button, FoldingList, makeStyles, space, Text, useTheme } from '../../ui';
import { FormRow } from '../items/FormRow';
import { useFormsContext } from '../items/FormsProvider';
import { inOrder, overrideDetail, overrideName } from './overrides';
import { OverrideForm } from './OverrideForm';

interface OverrideListProps {
  plan: AutoInvest;
  first: Month;
  value: number;
  onSave(plan: AutoInvest): Promise<void>;
  /** Can be undone. */
  onRemove(name: string, plan: AutoInvest): Promise<void>;
}

/** Months in which AutoInvest invests something else than usual. */
export function OverrideList({ plan, first, value, onSave, onRemove }: OverrideListProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { leave, saved, showSaved } = useFormsContext();
  const [open, setOpen] = useState<{ override?: Override }>();
  const { currency } = plan;
  const overrides = inOrder(plan.overrides);
  const without = (gone: Override | undefined) => overrides.filter(({ from }) => from !== gone?.from);
  const override = open?.override;
  return (
    <View style={styles.section}>
      <Text type={wide ? 'heading' : 'subheading'} role="heading" aria-level={3}>
        Overrides
      </Text>
      {overrides.length === 0 && <Text color="inkMuted">Invest a different amount in some months, or nothing at all.</Text>}
      <View>
        <FoldingList>
          {overrides.map((one) => (
            <FormRow
              key={one.from}
              name={overrideName(one)}
              detail={overrideDetail(one, plan)}
              saved={saved === savedKey(one)}
              onPress={() => leave(() => setOpen({ override: one }))}
            >
              <Amount money={{ minor: one.monthly, currency }} />
            </FormRow>
          ))}
        </FoldingList>
        <Button label="Add override" look="text" onPress={() => leave(() => setOpen({}))} />
      </View>
      {open && (
        <OverrideForm
          plan={plan}
          override={override}
          first={first}
          value={value}
          onSave={async (next) => {
            await onSave({ ...plan, overrides: inOrder([...without(override), next]) });
            showSaved(savedKey(next));
          }}
          onRemove={override && (() => onRemove(overrideName(override), { ...plan, overrides: without(override) }))}
          onClose={() => setOpen(undefined)}
        />
      )}
    </View>
  );
}

const savedKey = ({ from }: Override) => `override ${from}`;

const useStyles = makeStyles(({ colors, wide }) => ({
  section: { gap: space[8], paddingTop: wide ? space[28] : space[20], borderTopWidth: 1, borderTopColor: colors.line },
}));
