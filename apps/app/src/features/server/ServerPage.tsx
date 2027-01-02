import { Redirect } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { Invite, People, User } from '../../data/people';
import { useAccount } from '../../data/StoreProvider';
import { Button, Card, makeStyles, space, Text, useTheme } from '../../ui';
import { dateOf, dayOf } from '../account/days';
import { FormRow } from '../items/FormRow';
import { useFormsContext } from '../items/FormsProvider';
import { Messages } from '../items/Messages';
import { useNavigationContext } from '../navigation/NavigationProvider';
import { Page } from '../navigation/Page';
import { screenOf, SETTINGS } from '../navigation/places';
import { InviteWindow, NewInviteForm } from './InviteForms';
import { NewUserForm, UserForm } from './UserForms';
import { usePeople } from './usePeople';

/** Who uses this server. Only for its admin, in a browser. */
export function ServerPage() {
  const { people } = useAccount();
  return people ? <PeoplePage people={people} /> : <Redirect href="/" />;
}

type Open = { what: 'newUser' } | { what: 'user'; user: User } | { what: 'newInvite' } | { what: 'invite'; invite: Invite; created?: boolean };

function PeoplePage({ people }: { people: People }) {
  const styles = useStyles();
  const { wide } = useTheme();
  const { now, error, problem, removed, undo, ...change } = usePeople(people);
  const { saved, showSaved } = useFormsContext();
  const { jump } = useNavigationContext();
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const time = Date.now();
  /** The word after a name for a moment, such as "Added". */
  const done = (key: string, word: string) => (saved === `${key} ${word}` ? word : undefined);
  const column = wide && styles.column;
  return (
    <Page title="Server" back={wide ? undefined : { label: SETTINGS.name, onPress: () => jump(screenOf(SETTINGS)) }}>
      <Messages error={error} problem={problem} removed={removed} undo={undo} />
      {!now && error === undefined && <Text role="status">Looking for the users…</Text>}
      {now && (
        <View style={[styles.cards, wide && styles.columns]}>
          <View style={column}>
            <Card title="Users">
              <Rows intro="Everyone here has their own data. You see only their account, not their money.">
                {now.users.map((user) => (
                  <FormRow
                    key={user.id}
                    name={user.email}
                    detail={user.admin ? 'You, the admin' : user.usedAt === undefined ? 'Not signed in yet' : `Last used ${dayOf(user.usedAt, time)}`}
                    saved={done(user.id, 'Added') ?? done(user.id, 'Password changed')}
                    onPress={() => setOpen({ what: 'user', user })}
                  />
                ))}
              </Rows>
              <Button label="Add user" look="text" onPress={() => setOpen({ what: 'newUser' })} />
            </Card>
          </View>
          <View style={column}>
            <Card title="Invites">
              <Rows intro="With an invite, people create their own account and password. Each one works once, for 7 days.">
                {now.invites.map((invite) => (
                  <FormRow
                    key={invite.code}
                    action="Show link"
                    name={invite.email ?? 'Anyone with the link'}
                    detail={`Works until ${dateOf(invite.worksUntil, time)}`}
                    saved={done(invite.code, 'Created')}
                    onPress={() => setOpen({ what: 'invite', invite })}
                  />
                ))}
              </Rows>
              <Button label="Create invite" look="text" onPress={() => setOpen({ what: 'newInvite' })} />
            </Card>
          </View>
        </View>
      )}
      {open?.what === 'newUser' && <NewUserForm onSave={async (email, password) => showSaved(`${await change.addUser(email, password)} Added`)} onClose={close} />}
      {open?.what === 'user' && (
        <UserForm
          user={open.user}
          onSave={async (password) => {
            await change.changePassword(open.user.id, password);
            showSaved(`${open.user.id} Password changed`);
          }}
          onDelete={() => change.deleteUser(open.user.id)}
          onClose={close}
        />
      )}
      {open?.what === 'newInvite' && <NewInviteForm onSave={change.addInvite} onClose={(invite) => setOpen(invite && { what: 'invite', invite, created: true })} />}
      {open?.what === 'invite' && (
        <InviteWindow
          invite={open.invite}
          onRemove={() => change.removeInvite(open.invite)}
          onClose={(gone) => {
            if (open.created && !gone) showSaved(`${open.invite.code} Created`);
            close();
          }}
        />
      )}
    </Page>
  );
}

function Rows({ intro, children }: { intro: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View>
      <Text color="inkMuted" style={styles.intro}>
        {intro}
      </Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ wide }) => ({
  cards: { gap: wide ? space[20] : space[16] },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1 },
  intro: { paddingBottom: space[8] },
}));
