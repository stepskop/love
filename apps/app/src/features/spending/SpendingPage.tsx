import { View } from 'react-native';

import { Card, makeStyles, space, Text, useTheme } from '../../ui';
import { Messages } from '../items/Messages';
import { Page } from '../navigation/Page';
import { Waiting } from '../opening/Opening';
import { SectionList, Unreadable } from './SectionList';
import { Summary } from './Summary';
import { useSpendingPage, type SpendingPageState } from './useSpendingPage';

export function SpendingPage() {
  const { wide } = useTheme();
  const page = useSpendingPage();
  if (page.loaded && !wide) return <Narrow {...page} />;
  // One page for both. With another one, a click on the navigation is lost when the data comes during it.
  return <Page title="Expenses">{page.loaded ? <Wide {...page} /> : <Waiting error={page.error} />}</Page>;
}

function Wide(page: SpendingPageState) {
  const styles = useStyles();
  const { sections } = page;
  return (
    <>
      <Messages {...page} />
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
    </>
  );
}

function Narrow(page: SpendingPageState) {
  const { sections, unreadable } = page;
  return (
    <Page title="Expenses">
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
