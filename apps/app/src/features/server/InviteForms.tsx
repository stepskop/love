import { useRef, useState } from 'react';
import { View } from 'react-native';

import type { Invite } from '../../data/people';
import { Button, Labelled, makeStyles, TabSwitch, Text } from '../../ui';
import { dateOf } from '../account/days';
import { isEmail } from '../account/SignInCard';
import { FormWindow, OverPage } from '../items/FormWindow';
import { useSaving } from '../items/useSaving';
import { Lines, Problem, useAction } from '../settings/parts';
import { useCopy } from './useCopy';
import { EmailField } from './UserForms';

interface NewInviteFormProps {
  onSave(email: string | undefined): Promise<Invite>;
  /** Gets what was created, to show its link. */
  onClose(invite?: Invite): void;
}

export function NewInviteForm({ onSave, onClose }: NewInviteFormProps) {
  const styles = useStyles();
  const [who, setWho] = useState<'one' | 'anyone'>('one');
  const [email, setEmail] = useState('');
  const created = useRef<Invite>(undefined);
  const one = who === 'one';
  const form = useSaving({
    unsaved: one && email !== '',
    save: one && !isEmail(email) ? undefined : async () => void (created.current = await onSave(one ? email : undefined)),
    onClose: () => onClose(created.current),
    onlyDiscard: true,
  });
  return (
    <FormWindow small title="New invite" form={form} save="Create invite">
      <View style={styles.labelled}>
        <Text color="inkMuted">Who can use it</Text>
        <TabSwitch<'one' | 'anyone'>
          label="Who can use it"
          value={who}
          options={[
            { value: 'one', label: 'One email' },
            { value: 'anyone', label: 'Anyone with the link' },
          ]}
          onChange={setWho}
        />
      </View>
      {one ? (
        <EmailField value={email} onChange={setEmail} tried={form.tried} disabled={form.busy} hint="Only this email can be used for the new account." />
      ) : (
        <Text color="inkMuted">The first person who opens the link and creates an account.</Text>
      )}
    </FormWindow>
  );
}

interface InviteWindowProps {
  invite: Invite;
  onRemove(): Promise<void>;
  onClose(removed: boolean): void;
}

export function InviteWindow({ invite, onRemove, onClose }: InviteWindowProps) {
  const link = `${window.location.origin}/invite/${invite.code}`;
  const { copy, label } = useCopy('Copy link');
  const { error, busy, run } = useAction();
  return (
    <OverPage
      small
      title="Invite"
      onClose={() => onClose(false)}
      busy={busy}
      removeLabel="Remove the invite"
      onRemove={() =>
        void run(async () => {
          await onRemove();
          onClose(true);
        }, 'This was not removed.')
      }
      footer={
        <>
          <Problem text={error} />
          <Button label={label} look="main" wide onPress={() => copy(link)} />
        </>
      }
    >
      <Labelled id="link" label="Link" hint="Send it yourself, Love can’t send emails.">
        <Text type="bodyStrong" selectable>
          {link}
        </Text>
      </Labelled>
      <Lines lines={[['For', invite.email ?? 'Anyone with the link'], ['Works until', dateOf(invite.worksUntil, Date.now())]]} />
    </OverPage>
  );
}

const useStyles = makeStyles(() => ({ labelled: { gap: 6 } }));
