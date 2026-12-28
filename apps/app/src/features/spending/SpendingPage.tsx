import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Messages } from '../items/Messages';
import type { Param } from '../items/useForms';
import { BackLink } from '../navigation/BackLink';
import { Page } from '../navigation/Page';
import { SectionList, Unreadable } from './SectionList';
import { Summary } from './Summary';
import { useSpendingPage, type SpendingPageState } from './useSpendingPage';

/** `param` is the part of the address that says what is open. */
export function SpendingPage({ param }: { param: Param }) {
  const address = useLocalSearchParams<{ open?: string; item?: string }>()[param];
  const { wide } = useTheme();
  const page = useSpendingPage(address, param);
  if (!page.loaded) {
    return (
      <Page title="Spending">
        <Text role="status">{page.error ?? 'Opening your data…'}</Text>
      </Page>
    );
  }
  return wide ? <Wide {...page} /> : <Narrow {...page} />;
}

/** The form opens in the list, under its item or its group. */
function Wide(page: SpendingPageState) {
  const styles = useStyles();
  const { sections, form, open } = page;
  const lost = open?.what === 'item' && !sections.some(({ items, ended }) => [...items, ...ended].some(({ id }) => id === open.id));
  return (
    <Page title="Spending">
      <Messages {...page} />
      {lost && form?.content}
      <View style={styles.columns}>
        <View style={styles.list}>
          <Card>
            <View style={styles.sections}>
              {sections.map((section) => (
                <SectionList key={section.group ?? 'once'} section={section} {...page} />
              ))}
              <Unreadable {...page} />
            </View>
          </Card>
        </View>
        <View style={styles.summary}>
          <Summary {...page} />
        </View>
      </View>
    </Page>
  );
}

function Narrow(page: SpendingPageState) {
  const { sections, form, unreadable, close } = page;
  if (form) {
    return (
      <Page title={form.title} above={<BackLink label="Spending" onPress={close} />}>
        <Card>{form.content}</Card>
      </Page>
    );
  }
  return (
    <Page title="Spending">
      <Messages {...page} />
      <Summary {...page} />
      {sections.map((section) => (
        <Card key={section.group ?? 'once'}>
          <SectionList section={section} {...page} />
        </Card>
      ))}
      {unreadable.length > 0 && (
        <Card>
          <Unreadable {...page} />
        </Card>
      )}
    </Page>
  );
}

const useStyles = makeStyles(() => ({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[20] },
  list: { flex: 1 },
  sections: { gap: space[32] },
  summary: { width: 360 },
}));
