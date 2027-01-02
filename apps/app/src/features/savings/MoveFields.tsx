import type { Month } from '@love/core';
import { View } from 'react-native';

import { Field, makeStyles, space, Text } from '../../ui';
import { MonthSelect } from '../items/MonthSelect';

interface Move {
  /** Without a sign. */
  amount: string;
  out: boolean;
  month: Month;
}

interface MoveFieldsProps extends Move {
  year: number;
  problem?: string;
  /** What it does, while nothing is wrong. */
  text: string;
  onChange(part: Partial<Move>): void;
}

/** Money that is put in or taken out, and in which month. */
export function MoveFields({ amount, out, month, year, problem, text, onChange }: MoveFieldsProps) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <View style={styles.row}>
        <View style={styles.amount}>
          <Field
            label="Amount in Kč"
            kind="amount"
            value={amount}
            onChangeText={(amount) => onChange({ amount })}
            sign={{ minus: out, onChange: (out, amount) => onChange({ out, amount }), labels: { minus: 'Minus, take out', plus: 'Plus, put in' } }}
          />
        </View>
        <View style={styles.month}>
          <MonthSelect label="Month" value={month} year={year} onChange={(month) => onChange({ month })} />
        </View>
      </View>
      {/* Said at once, and always a line, so that the form doesn't move while typing. */}
      <Text type="small" role={problem ? 'alert' : 'status'} color={problem ? 'loss' : 'inkMuted'}>
        {problem ?? text}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  group: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  // The signs need space too.
  amount: { flexGrow: 1, flexBasis: '52%', flexShrink: 1 },
  month: { flexGrow: 1, flexBasis: '42%', flexShrink: 1 },
}));
