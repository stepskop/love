import { formatMoney, TAX_TEMPLATES_CHECKED, TAX_TEMPLATES_YEAR, type ExplainedNumber, type Month, type TaxPreset } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { MonthSelect } from '../items/MonthSelect';
import { useSaving } from '../items/useSaving';
import { SourceLink } from './SourceLink';

/** Its numbers in plain words, with sources. */
export function PresetExplained({ preset: { numbers, leavesOut } }: { preset: TaxPreset }) {
  return (
    <>
      <Card>
        <View>
          <Text type="heading">What the numbers mean</Text>
          <Text color="inkMuted">
            For {TAX_TEMPLATES_YEAR}, checked on {TAX_TEMPLATES_CHECKED}. They change every January.
          </Text>
        </View>
        <View>
          {numbers.map((one) => (
            <Explained key={one.name} {...one} />
          ))}
        </View>
      </Card>
      <Card>
        <Text type="subheading">What it leaves out</Text>
        <Text color="inkSoft">{leavesOut}</Text>
        <Text type="small" color="inkMuted">
          Love helps you plan and isn’t tax advice.
        </Text>
      </Card>
    </>
  );
}

/** Keeps an amount on one line: "16 745 Kč". */
const whole = (text: string) => text.replace(/(\d) (?=\d{3}|Kč)/g, '$1\u00a0');

function Explained({ number, name, why, source }: ExplainedNumber) {
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <Text type="heading" role="none" style={styles.number}>
        {whole(number)}
      </Text>
      <View style={styles.words}>
        <Text type="bodyStrong">{name}</Text>
        <Text color="inkSoft">{whole(why)}</Text>
        <SourceLink {...source} />
      </View>
    </View>
  );
}

interface PresetUseProps {
  year: number;
  /** Until its limit. Missing when it has none. */
  leftToLimit?: number;
  onUse(from: Month): Promise<void>;
  onClose(): void;
}

/** From when to use it. It is under the summary, because it is the next step after reading it. */
export function PresetUse({ year, leftToLimit, onUse, onClose }: PresetUseProps) {
  const { wide } = useTheme();
  const [from, setFrom] = useState<Month>(`${year}-01`);
  // The month alone isn't worth a question when leaving.
  const { busy, problem, save } = useSaving({ unsaved: false, save: () => onUse(from), onClose });
  return (
    <>
      {leftToLimit !== undefined && (
        <Text type="bodyStrong" color={leftToLimit < 0 ? 'loss' : 'profit'}>
          {formatMoney({ minor: Math.abs(leftToLimit), currency: CURRENCY })} {leftToLimit < 0 ? 'over' : 'below'} the limit
        </Text>
      )}
      <MonthSelect label="Use it from" value={from} year={year} onChange={setFrom} />
      {problem !== undefined && (
        <Text role="alert" color="loss">
          {problem}
        </Text>
      )}
      <Button label="Use this preset" look="main" wide={!wide} disabled={busy} onPress={save} />
      <Text type="small" color="inkMuted">
        It becomes your own setup. You can change every number in it, and go back to no taxes at any time.
      </Text>
    </>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  line: { flexDirection: wide ? 'row' : 'column', columnGap: space[20], rowGap: space[4], paddingVertical: space[16], borderTopWidth: 1, borderTopColor: colors.line },
  number: { width: wide ? 130 : undefined },
  words: { flex: wide ? 1 : undefined },
}));
