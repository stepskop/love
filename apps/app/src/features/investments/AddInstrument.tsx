import { symbolOf, type FoundInstrument, type Holding } from '@love/connections';
import { useState } from 'react';
import { View } from 'react-native';

import { useApps } from '../../data/AppsProvider';
import { Button, Field, makeStyles, Press, PressText, radius, size, space, Text } from '../../ui';
import { shortName, tickerOf } from './returns';

export interface Picked {
  name: string;
  symbol: string;
}

interface AddInstrumentProps {
  holdings: Holding[];
  /** The symbols that are there already. */
  taken: (string | undefined)[];
  onPick(picked: Picked): void;
  /** Without Yahoo Finance. */
  onType(): void;
  onClose(): void;
}

/** Finds an instrument in the portfolio or at Yahoo Finance. */
export function AddInstrument({ holdings, taken, onPick, onType, onClose }: AddInstrumentProps) {
  const styles = useStyles();
  const { search } = useApps();
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ found?: FoundInstrument[]; problem?: string }>();
  const [busy, setBusy] = useState(false);
  const find = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try {
      setResult({ found: await search(text) });
    } catch (error) {
      setResult({ problem: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };
  const free = <T extends { symbol?: string }>(all: T[]) => all.filter(({ symbol }) => symbol !== undefined && !taken.includes(symbol));
  const held = free(holdings.map(({ id, name }) => ({ symbol: symbolOf(id), name }))) as Picked[];
  const found = free(result?.found ?? []);
  const none = result?.found && (result.found.length > 0 ? 'All that was found is in your split already.' : 'Nothing found. Check the spelling, try the ISIN, or type it in yourself.');
  return (
    <View role="group" aria-label="Add instrument" style={styles.panel}>
      <View style={styles.search}>
        <View style={styles.fill}>
          <Field
            label="Add instrument"
            placeholder="Name, ticker or ISIN"
            onPage
            value={text}
            onChangeText={(next) => {
              setText(next);
              setResult(undefined);
            }}
            onSubmit={() => void find()}
            autoFocus
          />
        </View>
        <View>
          <Button label={busy ? 'Searching…' : 'Search'} disabled={busy} onPress={() => void find()} />
        </View>
      </View>
      {found.length === 0 && (
        <Text type="small" color={result?.problem === undefined ? 'inkMuted' : 'loss'} role={result ? 'alert' : undefined}>
          {result?.problem ?? none ?? 'Yahoo Finance sees what you search for, but never your amounts.'}
        </Text>
      )}
      {!result && held.length > 0 && (
        <View>
          <Text type="small" color="inkMuted" style={styles.over}>In your portfolio</Text>
          {held.map(({ symbol, name }) => (
            <Choice key={symbol} name={name} detail={tickerOf(symbol)} onPress={() => onPick({ symbol, name })} />
          ))}
        </View>
      )}
      {found.length > 0 && (
        <View>
          {found.map(({ symbol, name, exchange }) => (
            <Choice key={symbol} name={name} detail={[tickerOf(symbol), exchange].filter(Boolean).join(', ')} onPress={() => onPick({ symbol, name: shortName(name) })} />
          ))}
        </View>
      )}
      <View style={styles.end}>
        <Button label="Type it in yourself" look="text" onPress={onType} />
        <Button label="Close" fullLabel="Close search" look="text" onPress={onClose} />
      </View>
    </View>
  );
}

function Choice({ name, detail, onPress }: { name: string; detail: string; onPress(): void }) {
  const styles = useStyles();
  return (
    <Press hover="none" role="button" aria-label={`Add ${name}, ${detail}`} onPress={onPress} style={styles.choice}>
      {(hovered) => (
        <>
          <View style={styles.fill}>
            <Text type="bodyStrong">{name}</Text>
            <Text type="small" color="inkMuted">{detail}</Text>
          </View>
          <PressText hovered={hovered} type="bodyStrong">Add</PressText>
        </>
      )}
    </Press>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  panel: { gap: space[12], padding: space[16], borderRadius: radius.field, backgroundColor: colors.page },
  search: { flexDirection: 'row', alignItems: 'flex-end', gap: space[8] },
  fill: { flex: 1 },
  over: { paddingBottom: space[8] },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space[12], minHeight: size.large, paddingVertical: space[8], borderTopWidth: 1, borderColor: colors.line },
  end: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.line },
}));
