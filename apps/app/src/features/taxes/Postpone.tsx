import { formatMoney } from '@love/core';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Checkbox, makeStyles, PickRow, space, Text, useTheme } from '../../ui';
import { CURRENCY, monthName, monthsOf, nameOf, shortName } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { useSaving } from '../items/useSaving';
import type { PlanData } from '../plan/plan';
import { writeOpen } from './open';
import { allOf, invoicesOf, postponedOf, type Invoice } from './taxes';
import { useTaxes } from './TaxesProvider';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

interface PostponeProps {
  data: PlanData;
  year: number;
  /** Opens the form with its parts and the month. */
  onOpen(invoice: Invoice): void;
}

/** Moves income to next year, to stay below the limit. A tick moves a whole invoice, and is saved at once because another one brings it back. */
export function Postpone({ data, year, onOpen }: PostponeProps) {
  const styles = useStyles();
  const [unfolded, setUnfolded] = useState(false);
  const invoices = invoicesOf(data, year);
  const shown = unfolded ? invoices : invoices.filter(({ late }) => late);
  return (
    <Card>
      <View>
        <Text type="heading">Postpone income</Text>
        <Text color="inkMuted">Tick what should be paid in {monthName(`${year + 1}-01`)}. It then counts towards next year.</Text>
      </View>
      {invoices.length === 0 && <Text color="inkSoft">No income is planned for {year}.</Text>}
      <View>
        {(unfolded || shown.length < invoices.length) && (
          <View style={styles.fold}>
            <Button label={unfolded ? 'Hide earlier months' : 'Show earlier months'} look="text" onPress={() => setUnfolded(!unfolded)} />
          </View>
        )}
        {monthsOf(year).map((month) => {
          const inside = shown.filter(({ plannedFor }) => plannedFor === month);
          if (inside.length === 0) return null;
          return (
            <View key={month} style={styles.month}>
              <Text type="bodyStrong" role="heading" aria-level={3} style={styles.name}>
                {nameOf(month)}
              </Text>
              <View style={styles.invoices}>
                {inside.map((invoice) => (
                  <Row key={invoice.streamId} invoice={invoice} year={year} onOpen={() => onOpen(invoice)} />
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function Row({ invoice, year, onOpen }: { invoice: Invoice; year: number; onOpen(): void }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { postpone } = useTaxes();
  const { saved } = useFormsContext();
  const { busy, problem, now } = useSaving({ unsaved: false, save: undefined, onClose: () => {} });
  const { streamId, name, month, plannedFor, minor, parts } = invoice;
  const { state, minor: moved, to } = postponedOf(invoice);
  // Another part can already go to another month. Then the rest goes with it.
  const target = to[0] ?? `${year + 1}-01`;
  const detail = {
    none: parts.map((part) => part.name).join(', '),
    some: `${money(moved)} to ${to.map((one) => (wide ? monthName(one) : `${shortName(one)} ${one.slice(0, 4)}`)).join(' and ')}`,
    all: `Paid in ${to.map(monthName).join(' and ')}`,
  }[state];
  const title = `${name}, ${nameOf(plannedFor)}`;
  return (
    <View>
      <View style={styles.row}>
        <View style={styles.box}>
          <Checkbox
            hideLabel
            label={`Postpone ${title}`}
            checked={state === 'some' ? 'mixed' : state === 'all'}
            disabled={busy}
            onChange={(on) => now(() => postpone(invoice, on ? allOf(invoice, target) : { parts: new Map(), to: target }))}
          />
        </View>
        <View style={styles.invoice}>
          <PickRow
            edit
            name={name}
            detail={detail}
            detailColor={state === 'none' ? 'inkMuted' : 'chartOnce'}
            fullLabel={`Edit ${title}, ${money(minor)}, ${detail}`}
            saved={saved === writeOpen({ what: 'postpone', streamId, month })}
            onPress={onOpen}
          >
            {money(minor)}
          </PickRow>
        </View>
      </View>
      {problem !== undefined && (
        <Text role="alert" color="loss">
          {problem}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors, wide }) => ({
  fold: { alignItems: 'flex-start' },
  month: { flexDirection: wide ? 'row' : 'column', paddingVertical: space[8], borderTopWidth: 1, borderTopColor: colors.line },
  // In line with the name of the first income.
  name: wide ? { width: 120, paddingTop: space[12] } : { paddingTop: space[8] },
  invoices: wide ? { flex: 1 } : {},
  row: { flexDirection: 'row', alignItems: 'center' },
  // The box has more space around it to tap, and the row has some for its color.
  box: { marginLeft: -10 },
  invoice: { flex: 1, marginLeft: -space[8], marginRight: -space[12] },
}));
