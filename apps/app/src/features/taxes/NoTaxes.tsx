import { View } from 'react-native';

import { Button, Card, Text } from '../../ui';

/** What it means that nothing is taxed. `onUse` is missing while it can't be chosen. */
export function NoTaxes({ used, onUse }: { used: string | undefined; onUse?(): void }) {
  return (
    <Card>
      <View>
        <Text type="heading">No taxes</Text>
        <Text color="inkSoft">{used === undefined ? 'Not in use' : `In use. ${used}`}</Text>
      </View>
      {onUse && <Button label="Use this setup" look="text" onPress={onUse} />}
      <Text color="inkSoft">You enter your pay after tax, or don’t want taxes in your plan. What you enter under Income is counted as money you keep.</Text>
    </Card>
  );
}
