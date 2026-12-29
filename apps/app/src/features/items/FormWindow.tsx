import { useIsFocused, usePathname } from 'expo-router';
import type { ReactNode } from 'react';

import { Button, Text, Window } from '../../ui';
import { isAt, OVERVIEW, PLACES } from '../navigation/places';
import { useQuestion } from './FormsProvider';
import type { SavingForm } from './useSaving';

interface FormWindowProps {
  title: string;
  /** For one or two fields: on the phone, only as high as they are. */
  small?: boolean;
  /** From `useSaving`. */
  form: SavingForm;
  save?: string;
  /** What the trash does, for screen readers: "Remove Base pay". */
  remove?: string;
  onRemove?(): void;
  /** Why nothing was saved, when the form knows more than `useSaving`. */
  problem?: string;
  /** Instead of the button, such as a last question before something that can't be undone. */
  footer?: ReactNode;
  children: ReactNode;
}

/** Around every form: over the page, with Save at the bottom. */
export function FormWindow({ title, small, form, save = 'Save', remove, onRemove, problem = form.problem, footer, children }: FormWindowProps) {
  return (
    <OverPage
      title={title}
      small={small}
      onClose={form.leave}
      onRemove={onRemove}
      removeLabel={remove}
      busy={form.busy}
      mistakes={form.mistakes}
      footer={
        <>
          {problem !== undefined && (
            <Text role="alert" color="loss">
              {problem}
            </Text>
          )}
          {footer ?? <Button label={save} look="main" wide disabled={form.busy} onPress={form.save} />}
        </>
      }
    >
      {children}
    </OverPage>
  );
}

/** Instead of a form, when what it changes was removed on another device. */
export function Gone({ onClose }: { onClose(): void }) {
  return (
    <OverPage title="Not here any more" small onClose={onClose}>
      <Text color="inkSoft">This was removed, maybe on another device.</Text>
    </OverPage>
  );
}

/** What was typed stays in the form while another screen is shown, and comes back with it. */
export function OverPage(props: Omit<Parameters<typeof Window>[0], 'back'>) {
  return useIsFocused() ? <Shown {...props} /> : null;
}

function Shown({ children, ...props }: Omit<Parameters<typeof Window>[0], 'back'>) {
  const path = usePathname();
  const question = useQuestion();
  const { name } = PLACES.find((place) => isAt(path, place)) ?? OVERVIEW;
  return (
    <Window {...props} back={name}>
      {children}
      {question}
    </Window>
  );
}
