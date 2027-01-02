import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Invite, People, PeopleNow } from '../../data/people';
import { messageOf } from '../../data/StoreProvider';
import { useNotices } from '../notice/NoticeProvider';

/** Everyone on the server. Asks again each time the page is opened. */
export function usePeople(people: People) {
  const [now, setNow] = useState<PeopleNow>();
  const [error, setError] = useState<string>();
  const { showRemoved } = useNotices();

  /** Returns the id or the code of what was added. */
  const show = async (ask: Promise<PeopleNow>) => {
    const answer = await ask;
    setNow(answer);
    setError(undefined);
    return answer.added;
  };
  useFocusEffect(useCallback(() => void show(people.list()).catch((reason) => setError(messageOf(reason))), [people]));

  return {
    now,
    error,
    addUser: async (email: string, password: string) => (await show(people.addUser(email, password)))!,
    changePassword: async (id: string, password: string) => void (await show(people.changePassword(id, password))),
    deleteUser: async (id: string) => void (await show(people.deleteUser(id))),
    addInvite: async (email: string | undefined) => {
      const answer = await people.addInvite(email);
      setNow(answer);
      return answer.invites.find(({ code }) => code === answer.added)!;
    },
    removeInvite: async (invite: Invite) => {
      await show(people.removeInvite(invite.code));
      showRemoved({
        name: invite.email === undefined ? 'The invite' : `The invite for ${invite.email}`,
        note: 'Its link no longer works.',
        undo: async () => void (await show(people.bringBackInvite(invite.code))),
      });
    },
  };
}
