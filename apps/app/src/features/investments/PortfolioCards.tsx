import type { Portfolio } from '@love/connections';
import { formatMoney } from '@love/core';
import { View } from 'react-native';

import { Amount, Card, ListRow, makeStyles, radius, space, SplitBar, Text, useTheme, type ColorName } from '../../ui';
import { inWhole, partsOf, percentOf, slicesOf, type Slice } from './investments';

const gainColor = (gain: number): ColorName => (gain < 0 ? 'loss' : gain > 0 ? 'profit' : 'inkMuted');

/** "+€1 200 (12.0%)" */
function Return({ gain, cost, currency, small = false }: { gain: number; cost: number; currency: string; small?: boolean }) {
  const percent = percentOf(gain, cost);
  return (
    <Text type={small ? 'small' : 'body'} color={gainColor(gain)}>
      {formatMoney(inWhole(gain, currency), { sign: true })}
      {percent !== undefined && ` (${percent})`}
    </Text>
  );
}

/** What everything is worth, and where it came from. */
export function ValueCard({ portfolio, about }: { portfolio: Portfolio; about?: string }) {
  const { currency, value, cash, deposited, dividends, gain } = portfolio;
  const several = deposited.length > 1;
  return (
    <Card>
      <View>
        <Text color="inkMuted" role="heading" aria-level={2}>
          Portfolio value
        </Text>
        <Amount type="amountHero" money={inWhole(value, currency)} />
        {gain === undefined ? (
          <Text color="inkMuted">The return isn’t known, because you deposited in another currency.</Text>
        ) : (
          <Return gain={gain} cost={value - gain} currency={currency} />
        )}
      </View>
      <View>
        {deposited.map(({ minor, currency: paid }) => (
          <ListRow key={paid} name={several ? `Deposited in ${paid}` : 'Deposited'}>
            {formatMoney(inWhole(minor, paid))}
          </ListRow>
        ))}
        <ListRow name="Dividends">{formatMoney(inWhole(dividends, currency))}</ListRow>
        <ListRow name="Free cash">{formatMoney(inWhole(cash, currency))}</ListRow>
      </View>
      {about !== undefined && (
        <Text type="small" color="inkMuted">
          {about}
        </Text>
      )}
    </Card>
  );
}

/** How the portfolio is divided. The list explains the colors of the bar. */
export function DistributionCard({ portfolio }: { portfolio: Portfolio }) {
  const { wide } = useTheme();
  const slices = slicesOf(portfolio);
  return (
    <Card title="Distribution" tall={wide}>
      {slices.length === 0 ? (
        <Text color="inkMuted">You don’t own anything in this account yet.</Text>
      ) : (
        <>
          <SplitBar parts={partsOf(slices)} />
          {wide ? <Table slices={slices} currency={portfolio.currency} /> : <List slices={slices} currency={portfolio.currency} />}
        </>
      )}
    </Card>
  );
}

interface SlicesProps {
  slices: Slice[];
  currency: string;
}

function List({ slices, currency }: SlicesProps) {
  const styles = useStyles();
  return (
    <View>
      {slices.map(({ id, name, ticker, share, color, value, gain, cost }) => (
        <ListRow key={id} name={name} detail={`${ticker}, ${share}`} mark={<Mark color={color} />}>
          <View style={styles.amounts}>
            <Text type="bodyStrong">{formatMoney(inWhole(value, currency))}</Text>
            <Return gain={gain} cost={cost} currency={currency} small />
          </View>
        </ListRow>
      ))}
    </View>
  );
}

function Table({ slices, currency }: SlicesProps) {
  const styles = useStyles();
  return (
    <View role="table" aria-label="Distribution">
      <View role="row" style={[styles.row, styles.head]}>
        {['Name', 'Share', 'Value', 'Return'].map((name, i) => (
          <View key={name} role="columnheader" style={[styles.cell, i === 0 && styles.name]}>
            <Text color="inkMuted">{name}</Text>
          </View>
        ))}
      </View>
      {slices.map(({ id, name, ticker, share, color, value, gain, cost }) => (
        <View key={id} role="row" style={styles.row}>
          <View role="rowheader" style={[styles.cell, styles.name]}>
            <Mark color={color} />
            <View style={styles.words}>
              <Text type="bodyStrong">{name}</Text>
              <Text type="small" color="inkMuted">
                {ticker}
              </Text>
            </View>
          </View>
          <View role="cell" style={styles.cell}>
            <Text>{share}</Text>
          </View>
          <View role="cell" style={styles.cell}>
            <Text>{formatMoney(inWhole(value, currency))}</Text>
          </View>
          <View role="cell" style={styles.cell}>
            <Return gain={gain} cost={cost} currency={currency} />
          </View>
        </View>
      ))}
    </View>
  );
}

function Mark({ color }: { color: ColorName }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return <View style={[styles.mark, { backgroundColor: colors[color] }]} />;
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[16], paddingVertical: space[14], borderTopWidth: 1, borderColor: colors.line },
  head: { paddingTop: 0, borderTopWidth: 0 },
  cell: { flex: 1, alignItems: 'flex-end' },
  name: { flex: 2, flexDirection: 'row', alignItems: 'center', gap: space[12] },
  words: { flexShrink: 1 },
  amounts: { alignItems: 'flex-end' },
  mark: { width: space[14], height: space[14], borderRadius: radius.bar / 2 },
}));
