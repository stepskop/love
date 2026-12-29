import { useState } from 'react';
import { View } from 'react-native';

import type { User } from '../../data/people';
import { Button, Field, makeStyles, space } from '../../ui';
import { isEmail, SHORTEST_PASSWORD } from '../account/SignInCard';
import { FormWindow } from '../items/FormWindow';
import { useSaving } from '../items/useSaving';
import { Question } from '../settings/parts';
import { suggestPassword } from './password';
import { useCopy } from './useCopy';

interface NewUserFormProps {
  onSave(email: string, password: string): Promise<void>;
  onClose(): void;
}

export function NewUserForm({ onSave, onClose }: NewUserFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const right = isEmail(email) && password.length >= SHORTEST_PASSWORD;
  const form = useSaving({ unsaved: email !== '' || password !== '', save: right ? () => onSave(email, password) : undefined, onClose, onlyDiscard: true });
  return (
    <FormWindow small title="New user" form={form} save="Add user">
      <EmailField value={email} onChange={setEmail} tried={form.tried} disabled={form.busy} />
      <PasswordField
        label="Password"
        value={password}
        onChange={setPassword}
        hint={`At least ${SHORTEST_PASSWORD} characters. Love can’t send emails, so give it to them yourself.`}
        tried={form.tried}
        disabled={form.busy}
      />
    </FormWindow>
  );
}

interface UserFormProps {
  user: User;
  onSave(password: string): Promise<void>;
  onDelete(): Promise<void>;
  onClose(): void;
}

export function UserForm({ user, onSave, onDelete, onClose }: UserFormProps) {
  const [password, setPassword] = useState('');
  const [asking, setAsking] = useState(false);
  const form = useSaving({ unsaved: password !== '', save: password.length >= SHORTEST_PASSWORD ? () => onSave(password) : undefined, onClose, onlyDiscard: true });
  const then = user.admin ? 'Your other devices are signed out.' : 'They are signed out everywhere, so give them the new one yourself.';
  return (
    <FormWindow small title={user.email} form={form} save="Change password" remove={`Delete ${user.email}`} onRemove={user.admin ? undefined : () => setAsking(true)}>
      <PasswordField label="New password" value={password} onChange={setPassword} hint={`At least ${SHORTEST_PASSWORD} characters. ${then}`} tried={form.tried} disabled={form.busy} />
      <Question
        open={asking}
        title={`Delete ${user.email}?`}
        text="Their account and all their data on this server are deleted. This can’t be undone."
        yes="Delete user"
        busy={form.busy}
        onYes={() => void form.remove(onDelete).then(() => setAsking(false))}
        onClose={() => setAsking(false)}
      />
    </FormWindow>
  );
}

interface TypedProps {
  value: string;
  onChange(value: string): void;
  /** Save was pressed, so a mistake is shown. */
  tried: boolean;
  disabled: boolean;
}

export function EmailField({ value, onChange, tried, disabled, hint }: TypedProps & { hint?: string }) {
  return (
    <Field
      label="Email"
      kind="email"
      value={value}
      onChangeText={onChange}
      hint={hint}
      error={tried && !isEmail(value) ? 'Enter the whole email, such as eva@example.com.' : undefined}
      disabled={disabled}
      autoComplete="off"
      autoFocus
    />
  );
}

/** Shows what is typed, because it is for someone else. */
function PasswordField({ label, value, onChange, tried, disabled, hint }: TypedProps & { label: string; hint: string }) {
  const styles = useStyles();
  const { copy, label: copyLabel } = useCopy('Copy');
  return (
    <View>
      <Field
        label={label}
        kind="key"
        value={value}
        onChangeText={onChange}
        hint={hint}
        error={tried && value.length < SHORTEST_PASSWORD ? `Enter at least ${SHORTEST_PASSWORD} characters.` : undefined}
        disabled={disabled}
        autoComplete="off"
      />
      <View style={styles.buttons}>
        <Button label="Suggest a password" look="text" disabled={disabled} onPress={() => onChange(suggestPassword())} />
        <Button label={copyLabel} look="text" disabled={value === ''} onPress={() => copy(value)} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  buttons: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[20], marginBottom: -space[12] },
}));
