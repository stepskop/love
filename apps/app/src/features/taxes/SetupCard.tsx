import { formatMoney, type TaxYear } from '@love/core';
import { Pressable, View } from 'react-native';

import { Amount, Badge, makeStyles, Progress, radius, Saved, space, Text, useTheme } from '../../ui';
import { CURRENCY, whole } from '../items/items';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

interface SetupCardProps {
  name: string;
  /** Under the name: "Your setup" */
  about: string;
  year: number;
  result?: TaxYear;
  /** Why there is no result. */
  problem?: string;
  inUse: boolean;
  picked: boolean;
  saved?: boolean;
  /** Missing when there is nothing to choose from. */
  onPress?(): void;
}

/** One way to be taxed, with what it means for the year. */
export function SetupCard({ name, about, year, result, problem, inUse, picked, saved = false, onPress }: SetupCardProps) {
  const styles = useStyles();
  const { wide } = useTheme();
  const comparing = onPress !== undefined;
  const inside = (
    <>
      <View>
        <View style={styles.row}>
          <Text type="bodyStrong" style={styles.name}>
            {name}
          </Text>
          {inUse && <Badge>In use</Badge>}
          {saved && <Saved />}
          {!wide && comparing && result && <Amount money={whole(result.taxes)} />}
        </View>
        <Text type="small" color="inkMuted">
          {about}
        </Text>
      </View>
      {result ? (
        <>
          {(wide || !comparing) && (
            <View>
              <Text color="inkMuted">Taxes for {year}</Text>
              <Amount type="amount" money={whole(result.taxes)} />
            </View>
          )}
          {comparing && <Progress label={`${name}, share of income`} value={Math.min(1, result.shareOfIncome)} />}
          <View style={!wide && styles.row}>
            {comparing && <Text color="inkMuted">{result.taxes === 0 ? '0' : (result.shareOfIncome * 100).toFixed(1)}% of income</Text>}
            <Text type="bodyStrong">You keep {formatMoney(whole(result.keptPerMonth))} a month</Text>
          </View>
          {result.leftToLimit !== undefined && result.leftToLimit < 0 && (
            <Text type="small" color="loss">
              Your income is {money(-result.leftToLimit)} over its limit.
            </Text>
          )}
        </>
      ) : (
        <Text color="loss">{problem}</Text>
      )}
    </>
  );
  const style = [styles.card, picked && styles.picked];
  if (!comparing) return <View style={style}>{inside}</View>;
  return (
    <Pressable role="button" aria-pressed={picked} onPress={onPress} style={style}>
      {inside}
    </Pressable>
  );
}

/** Beside "No taxes", before anything is set up. */
export function SetUpCard({ onPress }: { onPress(): void }) {
  const styles = useStyles();
  return (
    <Pressable role="button" onPress={onPress} style={styles.card}>
      <View>
        <Text type="bodyStrong" color="accentText">
          Set up taxes
        </Text>
        <Text type="small" color="inkMuted">
          Freelancer, or paid before tax
        </Text>
      </View>
      <Text color="inkSoft">See what you will owe, when to pay it, and how close you are to your yearly income limit.</Text>
      <Text type="bodyStrong">Czech presets, or your own rules</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  card: {
    ...(wide && { flexGrow: 1, flexShrink: 1, flexBasis: 250 }),
    gap: space[12],
    padding: wide ? space[20] : space[16],
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  picked: { borderColor: colors.accent },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[12] },
  name: { flex: 1 },
}));
