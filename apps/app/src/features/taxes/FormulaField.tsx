import { View } from 'react-native';

import { Field, FormulaChip, makeStyles, space, Text } from '../../ui';

interface FormulaFieldProps {
  value: string;
  onChange(value: string): void;
  /** What `income` means here. */
  income: string;
  /** Names that can be used. */
  names: string[];
  error?: string;
}

export function FormulaField({ value, onChange, income, names, error }: FormulaFieldProps) {
  const styles = useStyles();
  return (
    <View style={styles.formula}>
      <Field label="Formula" kind="formula" value={value} onChangeText={onChange} error={error} hint={`income is ${income}. Works with + − * / and %, plus min, max, round and if.`} />
      <Text type="small" color="inkMuted">
        You can use
      </Text>
      <View style={styles.names}>
        {names.map((name) => (
          <FormulaChip key={name} name={name} onPress={() => onChange(value === '' || /[\s(]$/.test(value) ? value + name : `${value} ${name}`)} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  formula: { gap: space[8] },
  names: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8] },
}));
