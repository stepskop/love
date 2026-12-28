import { Page } from '../features/navigation/Page';
import { Text } from '../ui';

export default function NotFound() {
  return (
    <Page title="Nothing here">
      <Text color="inkSoft">This address doesn’t exist. Choose a screen from the menu.</Text>
    </Page>
  );
}
