import type { TaxRule, TaxSetup } from '@love/core';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Amount, Card, Checkbox, Field, makeStyles, Select, space, TabSwitch, Text } from '../../ui';
import { FormButtons } from '../items/FormButtons';
import { CURRENCY, longNames, nameOf } from '../items/items';
import { Preview } from '../items/Preview';
import { useDraft } from '../items/useDraft';
import { useSaving } from '../items/useSaving';
import type { PlanData } from '../plan/plan';
import { FormulaField } from './FormulaField';
import { readRule, toRuleDraft, type RuleDraft } from './ruleDraft';
import { entriesOf, namesFor, problemIn, put, yearWith } from './taxes';

export interface SetupFormProps {
  setup: TaxSetup;
  data: PlanData;
  year: number;
  /** A sentence about why something else can't be opened yet. */
  notice?: string;
  onChanged(unsaved: boolean): void;
  onSave(setup: TaxSetup): Promise<void>;
  onCancel(): void;
}

/** One tax of a setup. Without `rule`, a new one. */
export function TaxForm({ setup, rule, data, year, notice, onChanged, onSave, onCancel }: SetupFormProps & { rule?: TaxRule }) {
  const styles = useStyles();
  const { draft, unsaved, change, settle } = useDraft(toRuleDraft(rule));
  const { busy, tried, problem, save, remove } = useSaving(unsaved, onChanged);

  const read = readRule(draft, rule, setup);
  const next = read.rule && { ...setup, rules: put(setup.rules, rule?.key, read.rule) };
  const wrong = next && problemIn(next, data, year);
  // A mistake in a formula shows while typing. The empty fields of a new tax only after Save.
  const shown = tried ? read.problems : {};
  const entries = next && !wrong ? entriesOf(yearWith(next, data, year).result, read.rule!.key) : undefined;

  const without = { ...setup, rules: setup.rules.filter((other) => other !== rule) };
  const [stuck, setStuck] = useState<string>();
  const monthly = draft.per === 'month';
  return (
    <Card>
      <View style={styles.top}>
        <View style={styles.name}>
          <Field label="Name" value={draft.name} onChangeText={(name) => change({ name })} error={shown.name} autoFocus={!rule} />
        </View>
        {entries && (
          <View>
            <Text color="inkMuted">{monthly ? 'In January' : `For ${year}`}</Text>
            <Amount type="amount" money={{ minor: entries[0]?.amount.minor ?? 0, currency: CURRENCY }} />
          </View>
        )}
      </View>

      <Labelled label="Amount">
        <TabSwitch<RuleDraft['kind']>
          label="Amount"
          value={draft.kind}
          options={[
            { value: 'fixed', label: 'Fixed' },
            { value: 'formula', label: 'Formula' },
          ]}
          onChange={(kind) => change({ kind })}
        />
      </Labelled>
      {draft.kind === 'fixed' ? (
        <Field label="Amount in Kč" kind="signed" value={draft.amount} onChangeText={(amount) => change({ amount })} error={shown.amount} />
      ) : (
        <FormulaField
          value={draft.expression}
          onChange={(expression) => change({ expression })}
          income={monthly ? 'the month’s income' : 'the whole year’s income'}
          names={namesFor(setup, { per: draft.per, rule: rule?.key })}
          error={shown.expression ?? wrong}
        />
      )}

      <Labelled label="Repeats">
        <TabSwitch<RuleDraft['per']>
          label="Repeats"
          value={draft.per}
          options={[
            { value: 'month', label: 'Every month' },
            { value: 'year', label: 'Once a year' },
          ]}
          onChange={(per) => change({ per })}
        />
      </Labelled>

      <Checkbox label="Taken before I’m paid" explanation="Turn on for a job, where the employer pays it for you." checked={draft.before} onChange={(before) => change({ before })} />
      {!draft.before && (
        <View style={styles.due}>
          <View style={styles.cell}>
            <Select
              label="Paid on day"
              value={String(draft.dueDay)}
              options={Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
              onChange={(day) => change({ dueDay: Number(day) })}
              hint={draft.dueDay > 28 ? 'In shorter months, on the last day.' : undefined}
            />
          </View>
          {!monthly && (
            <View style={styles.cell}>
              <Select
                label="In the next year’s"
                value={String(draft.dueMonth)}
                options={longNames.map((name, i) => ({ value: String(i + 1), label: name }))}
                onChange={(month) => change({ dueMonth: Number(month) })}
              />
            </View>
          )}
        </View>
      )}

      {entries && monthly && <Preview title={`${year} preview`} year={year} amounts={entries.map(({ amount }) => amount.minor)} />}
      {entries && !monthly && (
        <Text color="inkMuted">
          Worked out once from the whole year and {draft.before ? 'taken' : 'paid'} in {entries[0] ? `${nameOf(entries[0].dueOn.slice(0, 7))} ` : ''}
          {year + 1}.
        </Text>
      )}

      {/* A fixed amount has no formula to show it at, so the mistake is in another tax. */}
      <FormButtons
        problem={problem ?? notice ?? stuck ?? (draft.kind === 'fixed' ? wrong : undefined)}
        busy={busy}
        onSave={() =>
          save(next !== undefined && !wrong, async () => {
            await onSave(next!);
            settle();
          })
        }
        onCancel={onCancel}
        remove="Remove this tax"
        onRemove={
          rule &&
          (() => {
            const used = problemIn(without, data, year);
            setStuck(used && `Another tax uses this one. ${used}`);
            if (!used) remove(() => onSave(without));
          })
        }
      />
    </Card>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.labelled}>
      <Text color="inkMuted">{label}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  top: { flexDirection: wide ? 'row' : 'column-reverse', alignItems: wide ? 'flex-end' : 'stretch', gap: space[16] },
  name: wide ? { flex: 1 } : {},
  labelled: { gap: 6 },
  due: { flexDirection: 'row', flexWrap: 'wrap', gap: space[12] },
  cell: { flexGrow: 1, flexBasis: '40%' },
}));
