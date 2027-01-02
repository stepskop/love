import type { Money } from '@love/core';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  Amount,
  Badge,
  Button,
  Card,
  Checkbox,
  ChoiceCard,
  DateField,
  Dialog,
  Field,
  FilterPills,
  FormulaChip,
  Icon,
  ListRow,
  makeStyles,
  Note,
  NoticeBar,
  PickRow,
  Progress,
  RangePills,
  Select,
  size,
  space,
  SplitBar,
  TabSwitch,
  Text,
  Window,
  type IconName,
} from '../ui';
import { AppearanceCard } from '../features/settings/AppearanceCard';

const czk = (whole: number): Money => ({ minor: whole * 100, currency: 'CZK' });
const eur = (whole: number): Money => ({ minor: whole * 100, currency: 'EUR' });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June'].map((name, i) => ({ value: `2028-0${i + 1}`, label: `${name} 2028` }));
const ICONS: IconName[] = ['overview', 'income', 'spending', 'investments', 'invoices', 'taxes', 'settings', 'more', 'device', 'server', 'refresh', 'close', 'trash'];

/** Every component on one page. No link leads here: open /components. All names and amounts are made up. */
export default function Components() {
  const styles = useStyles();
  const [repeats, setRepeats] = useState('quarterly');
  const [range, setRange] = useState('year');
  const [shown, setShown] = useState('all');
  const [date, setDate] = useState('2038-04-08');
  const [month, setMonth] = useState('2028-01');
  const [name, setName] = useState('Quarterly bonus');
  const [goal, setGoal] = useState('100 000');
  const [server, setServer] = useState('love.example.com');
  const [formula, setFormula] = useState('base * 3 * target');
  const [reaches, setReaches] = useState(true);
  const [listed, setListed] = useState(false);
  const [picked, setPicked] = useState('bonus');
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState<'small' | 'big'>();
  const [presses, setPresses] = useState(0);
  const press = () => setPresses(presses + 1);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
      <Text type="title">Components</Text>

      <View style={styles.columns}>
        <View style={styles.column}>
          <AppearanceCard />

          <Card title="Buttons">
            <View style={styles.line}>
              <Button label="Issue in Fakturoid" look="main" onPress={press} />
              <Button label="Cancel" onPress={press} />
              <Button label="Switched off" look="main" disabled onPress={press} />
            </View>
            <View style={styles.line}>
              <View>
                <Button label="Add income" look="text" onPress={press} />
              </View>
              <View>
                <Button label="Remove" look="remove" onPress={press} />
              </View>
              <Button label="New client" look="outline" onPress={press} />
              <Button label="Open a dialog" onPress={() => setAsking(true)} />
              <Button label="Open a form" onPress={() => setEditing('big')} />
              <Button label="Open a short form" onPress={() => setEditing('small')} />
            </View>
            <Button label="New income" look="main" wide onPress={press} />
            <Text type="small" color="inkMuted">
              Pressed {presses} times
            </Text>
          </Card>

          <Card title="Fields">
            <Field label="Name" value={name} onChangeText={setName} />
            <Field label="Goal, €" kind="amount" value={goal} onChangeText={setGoal} />
            <Field
              label="Server address"
              value={server}
              onChangeText={setServer}
              error={server.startsWith('https://') ? undefined : 'Start with https://'}
            />
            <View style={styles.tight}>
              <Field label="Formula" kind="formula" value={formula} onChangeText={setFormula} hint="Use + − * / and brackets." />
              <View style={styles.line}>
                {['base', 'target', 'performance'].map((key) => (
                  <FormulaChip key={key} name={key} onPress={() => setFormula(`${formula} ${key}`)} />
                ))}
              </View>
            </View>
            <Field label="Yearly income limit, Kč" kind="amount" value="" placeholder="No limit" onChangeText={() => {}} />
            <Field label="Move, Kč" kind="amount" value="103 000" disabled onChangeText={() => {}} />
            <DateField label="Goal date" value={date} onChange={setDate} min="2027-01-01" start="2038-04-08" />
            <Select label="To" value={month} options={MONTHS} onChange={setMonth} />
          </Card>

          <Card title="Choices">
            <TabSwitch
              label="Repeats"
              value={repeats}
              options={[
                { value: 'monthly', label: 'Monthly' },
                { value: 'quarterly', label: 'Quarterly' },
                { value: 'once', label: 'Once' },
              ]}
              onChange={setRepeats}
            />
            <RangePills
              label="Range"
              value={range}
              options={[
                { value: 'back', label: '−1Y', fullLabel: 'Last 12 months' },
                { value: 'year', label: '2027', fullLabel: 'All of 2027' },
                { value: 'half', label: '+6M', fullLabel: 'Next 6 months' },
                { value: 'custom', icon: 'calendar', fullLabel: 'Choose months' },
              ]}
              onChange={setRange}
            />
            <FilterPills
              label="Show"
              value={shown}
              options={[
                { value: 'all', label: 'All' },
                { value: 'unpaid', label: 'Unpaid' },
                { value: 'paid', label: 'Paid' },
              ]}
              onChange={setShown}
            />
            <Checkbox
              label="Reaches my bank account"
              explanation="Turn off for items that are only on the invoice, like office rental."
              checked={reaches}
              onChange={setReaches}
            />
            <Checkbox label="Reaches my bank" checked={listed} onChange={setListed} />
            <Checkbox label="A part of it" checked="mixed" onChange={press} />
          </Card>
        </View>

        <View style={styles.column}>
          <Card>
            <Text color="inkSoft">Free money at the end of January</Text>
            <Amount type="amountHero" money={czk(72_369)} color="profit" />
            <Amount type="amountLarge" money={eur(12_345)} />
            <Amount type="amount" money={czk(131_500)} />
            <View style={styles.line}>
              <Amount money={eur(1_200)} sign color="profit" />
              <Amount money={eur(-1_200)} sign color="loss" />
            </View>
          </Card>

          <Card title="Rows">
            <View>
              <ListRow name="Invoiced">
                <Amount money={czk(153_500)} />
              </ListRow>
              <ListRow name="Taxes">
                <Amount money={czk(-9_661)} />
              </ListRow>
              <ListRow name="A client with a very long name that needs two lines" detail="Due 8 Jan">
                <Amount money={czk(15_000)} />
              </ListRow>
            </View>
            <View>
              <ListRow name="Monthly payment" detail="Every month, day 20" onPress={press}>
                <Amount money={czk(9_661)} />
              </ListRow>
              <ListRow name="Yearly income limit" detail="17 500 Kč left in 2027" onPress={press}>
                <Amount money={czk(1_500_000)} />
              </ListRow>
            </View>
            <View>
              <PickRow name="Base pay" detail="Every month" picked={picked === 'base'} onPress={() => setPicked('base')}>
                <Amount money={czk(95_000)} />
              </PickRow>
              <PickRow name="Conference" detail="Once, in June" saved onPress={press}>
                <Amount money={czk(15_000)} />
              </PickRow>
              <PickRow name="Quarterly bonus" detail="Jan, Apr, Jul, Oct, formula" picked={picked === 'bonus'} onPress={() => setPicked('bonus')}>
                <Amount money={czk(28_500)} />
              </PickRow>
            </View>
          </Card>

          <Card title="Bars and notes">
            <View style={styles.tight}>
              <View style={styles.between}>
                <Text>Home</Text>
                <Text type="bodyStrong">51%</Text>
              </View>
              <Progress label="Home" value={0.51} />
            </View>
            <View style={styles.tight}>
              <View style={styles.between}>
                <Text>Yearly limit</Text>
                <Text type="bodyStrong" color="loss">
                  12 000 Kč over the limit
                </Text>
              </View>
              <Progress label="Yearly limit" value={1.01} />
            </View>
            <SplitBar
              parts={[
                { name: 'First fund 60%', share: 60, color: 'chartIncome' },
                { name: 'Second fund 25%', share: 25, color: 'chartSecond' },
                { name: 'Third fund 15%', share: 15, color: 'chartThird' },
              ]}
            />
            <Note>Your free money runs out. Cut expenses, or pause investing.</Note>
            <NoticeBar text="Base pay was removed." action={{ label: 'Undo', onPress: press }} />
            <Badge>In use</Badge>
          </Card>

          <Card title="Type and icons">
            <Text type="subheading">Shared values</Text>
            <Text>Reaches your bank</Text>
            <Text type="small" color="inkMuted">
              Every month, formula
            </Text>
            <Text type="formula">base * 3 * target</Text>
            <View style={styles.line}>
              {ICONS.map((icon) => (
                <View key={icon} style={styles.icon}>
                  <Icon name={icon} color="inkSoft" />
                  <Text type="caption" color="inkSoft">
                    {icon}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <ChoiceCard icon="device" name="Only on this device" detail="No account, no internet needed." on onPress={press} />
          <ChoiceCard icon="server" name="On this device and a server" detail="Syncs your computer and phone. Still works offline." onPress={press} />
        </View>
      </View>
      {editing && (
        <Window
          title="Quarterly bonus"
          back="Components"
          small={editing === 'small'}
          onClose={() => setEditing(undefined)}
          onRemove={() => setEditing(undefined)}
          removeLabel="Remove Quarterly bonus"
          footer={<Button label="Save" look="main" wide onPress={() => setEditing(undefined)} />}
        >
          <Field label="Name in the list" value={name} onChangeText={setName} />
        </Window>
      )}
      <Dialog open={asking} title="Save your changes?" text="You changed something here, and it isn’t saved yet." onClose={() => setAsking(false)}>
        <Button label="Save changes" look="main" onPress={() => setAsking(false)} />
        <View>
          <Button label="Keep editing" look="text" onPress={() => setAsking(false)} />
        </View>
      </Dialog>
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors, wide, scale }) => {
  const gap = wide ? space[20] : space[16];
  return {
    scroll: { flex: 1, backgroundColor: colors.page },
    page: {
      width: '100%',
      maxWidth: wide ? size.page : size.phone / scale,
      alignSelf: 'center',
      paddingHorizontal: wide ? space[20] : space[16],
      paddingTop: wide ? space[32] : 64,
      paddingBottom: space[56],
      gap,
    },
    columns: { flexDirection: wide ? 'row' : 'column', gap },
    column: { gap, ...(wide && { flex: 1 }) },
    line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[12] },
    between: { flexDirection: 'row', justifyContent: 'space-between', gap: space[12] },
    tight: { gap: space[8] },
    icon: { alignItems: 'center', gap: space[4] },
  };
});
