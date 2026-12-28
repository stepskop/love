import { formatMoney, NO_TAXES } from '@love/core';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, ListRow, makeStyles, space, Text, useTheme } from '../../ui';
import { CURRENCY } from '../items/items';
import { useFormsContext } from '../items/FormsProvider';
import { FormRow } from '../items/FormRow';
import { Messages } from '../items/Messages';
import type { Param } from '../items/useForms';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { useLayout } from './layout';
import { NoTaxes } from './NoTaxes';
import { SetupCard } from './SetupCard';
import { SetupSummary } from './SetupSummary';
import { describeRule, describeUse, entriesOf, sumOf } from './taxes';
import { useSetupsPage, type SetupsPageState } from './useSetupsPage';

const money = (minor: number) => formatMoney({ minor, currency: CURRENCY });

/** `param` is the part of the address that says which form is open. */
export function SetupsPage({ param }: { param: Param }) {
  const styles = useStyles();
  const layout = useLayout();
  const { setup, ...address } = useLocalSearchParams<{ setup?: string; open?: string; item?: string }>();
  const { wide } = useTheme();
  const { leave } = useFormsContext();
  const page = useSetupsPage(setup, address[param], param);
  const { form, alone, loaded, error, setups, unreadable, year, onOpen, close } = page;
  const chosen = setups.find((one) => one.setup.id === page.setup.id);
  if (!wide && form) {
    return (
      <Page title={form.title} above={<BackLink label="Tax setups" onPress={close} />}>
        {form.content}
      </Page>
    );
  }
  const income = setups.find(({ result }) => result)?.result?.income;
  const more = (
    <View style={styles.more}>
      <Button label="Browse presets" look="outline" wide={!wide} onPress={() => leave(() => router.push('/taxes/presets'))} />
      <Button label="New setup" look="outline" wide={!wide} onPress={() => onOpen({ what: 'new' })} />
    </View>
  );
  const noTaxes = page.setup.id === NO_TAXES;
  return (
    <Page title="Tax setups" above={<BackLink label="Taxes" onPress={() => router.dismissTo('/taxes')} />} beside={wide && loaded && more}>
      {!loaded && <Text role="status">{error ?? 'Opening your data…'}</Text>}
      {income !== undefined && income > 0 && <Text color="inkSoft">The same {money(income)} of income, taxed in different ways.</Text>}
      <Messages {...page} />
      {alone && <View style={styles.alone}>{form?.content}</View>}
      <View style={layout.cards}>
        {setups.map(({ setup: { id, name }, ...one }) => (
          <SetupCard key={id} {...one} name={name} about={id === NO_TAXES ? 'The default' : 'Your setup'} year={year} picked={page.setup.id === id} saved={page.saved === id} onPress={() => page.choose(id)} />
        ))}
      </View>
      {unreadable.length > 0 && (
        <Card>
          {unreadable.map(({ id, name }) => (
            <ListRow key={id} name={name || 'A setup'} detail="From a newer version of Love. Update the app to see it." />
          ))}
        </Card>
      )}
      {chosen && (
        <View style={layout.columns}>
          <View style={layout.main}>{noTaxes ? <ChosenNoTaxes {...page} /> : <Setup {...page} chosen={chosen} />}</View>
          {wide && chosen.result && (
            <View style={layout.summary}>
              <SetupSummary setup={chosen.setup} result={chosen.result} year={year} />
            </View>
          )}
        </View>
      )}
      {!wide && loaded && more}
    </Page>
  );
}

type Chosen = SetupsPageState['setups'][number];

function ChosenNoTaxes({ uses, taxed, open, form, onOpen }: SetupsPageState) {
  const styles = useStyles();
  const using = open?.what === 'use' && form;
  return (
    <>
      {using && <View style={styles.alone}>{form.content}</View>}
      <NoTaxes used={describeUse(uses, NO_TAXES)} onUse={taxed && !using ? () => onOpen({ what: 'use' }) : undefined} />
    </>
  );
}

/** What the chosen setup is made of. On a wide screen, a form opens in the place of what it changes. */
function Setup({ chosen: { setup, result }, uses, year, open, saved, onOpen, form }: SetupsPageState & { chosen: Chosen }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const used = describeUse(uses, setup.id);
  const editing = wide && (open?.what === 'setup' || open?.what === 'use');
  const adding = (what: 'tax' | 'value') => wide && open?.what === what && open.key === undefined;
  const row = (what: 'tax' | 'value', key: string, name: string, detail: string, amount?: string) => (
    <FormRow
      key={key}
      name={name}
      detail={detail}
      saved={saved === `${setup.id} ${what} ${key}`}
      onPress={() => onOpen({ what, key })}
      form={open?.what === what && open.key === key && form?.content}
    >
      {amount}
    </FormRow>
  );
  const { yearlyIncomeLimit: limit } = setup;
  return (
    <Card>
      {editing && form?.content}
      <View>
        <Text type="heading">{setup.name}</Text>
        <Text color="inkSoft">{used === undefined ? 'Not in use' : `In use. ${used}`}</Text>
        <Text color="inkSoft">{limit === undefined ? 'No yearly income limit' : `Yearly income limit ${money(limit)}`}</Text>
      </View>
      {!editing && (
        <View style={styles.actions}>
          <Button label={used === undefined ? 'Use this setup' : 'Change when it’s used'} look="text" onPress={() => onOpen({ what: 'use' })} />
          <Button label="Edit setup" look="text" onPress={() => onOpen({ what: 'setup' })} />
        </View>
      )}

      <View>
        <Text type="subheading">Taxes</Text>
        {setup.rules.map((rule) => row('tax', rule.key, rule.name, describeRule(rule), result && `${money(sumOf(entriesOf(result, rule.key)))}${wide ? ` for ${year}` : ''}`))}
        {adding('tax') ? form?.content : <Button label="Add tax" look="text" onPress={() => onOpen({ what: 'tax' })} />}
      </View>

      <View>
        <Text type="subheading">Shared values</Text>
        <Text type="small" color="inkMuted">
          Work something out once and use it in every formula.
        </Text>
        {setup.values.map(({ key, expression }) => row('value', key, key, expression))}
        {adding('value') ? form?.content : <Button label="Add value" look="text" onPress={() => onOpen({ what: 'value' })} />}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  more: { flexDirection: wide ? 'row' : 'column', gap: wide ? space[12] : space[16] },
  // The form has space around it for a list. The page has its own.
  alone: { marginVertical: -space[8] },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20], marginTop: -space[12] },
}));
