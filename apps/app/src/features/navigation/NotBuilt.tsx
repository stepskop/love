import { Card, Text } from '../../ui';
import { Page } from './Page';

/** For screens that are designed and come later. */
export function NotBuilt({ title }: { title: string }) {
  return (
    <Page title={title}>
      <Card>
        <Text color="inkSoft">This screen isn’t built yet. Incomes, Taxes and Expenses work.</Text>
      </Card>
    </Page>
  );
}
