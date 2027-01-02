import { useState } from 'react';

import { needsPin, type LockSettings, type UnlockWith } from '../../data/lock';
import { messageOf } from '../../data/StoreProvider';
import { Button, Card, Checkbox, Select, Text } from '../../ui';
import { useLock } from '../lock/LockProvider';
import { fromTime, honestNote, lockAgain, toTime, usedWay, waysToUnlock } from '../lock/words';
import { Problem } from './parts';

/** Only where the data is on the device. In a browser, signing out is the lock. */
export function LockCard() {
  const lock = useLock();
  return lock && <AppLockCard {...lock} />;
}

function AppLockCard({ lock, settings, ways, confirm, choosePin }: NonNullable<ReturnType<typeof useLock>>) {
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const { system } = lock.owner;
  const options = waysToUnlock(system, ways);
  const way = usedWay(settings.with, options);
  const again = lockAgain(system);

  /** Everything that makes the lock weaker or different asks first who this is. */
  const change = async (next: Partial<LockSettings>, newPin = false) => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      if (!(await confirm())) return;
      const wanted = { on: settings.on, with: way, afterMs: settings.afterMs, ...next };
      let pin: string | undefined;
      if (wanted.on && needsPin(wanted) && (newPin || !(await lock.hasPin()))) {
        pin = await choosePin();
        if (pin === undefined) return;
      }
      await lock.change(wanted, pin);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="App lock">
      <Checkbox label="Lock the app" detail="Ask who you are when Love opens." checked={settings.on} disabled={busy} onChange={(on) => void change({ on })} />
      {settings.on && (
        <>
          <Select<UnlockWith> label="Unlock with" value={way} options={options} disabled={busy} onChange={(value) => void change({ with: value })} />
          {way !== 'device' && <Button label="Change PIN" disabled={busy} onPress={() => void change({}, true)} />}
          <Select label={again.label} value={fromTime(settings.afterMs)} options={again.options} disabled={busy} onChange={(value) => void change({ afterMs: toTime(value) })} />
        </>
      )}
      <Problem text={error} />
      <Text type="small" color="inkMuted">
        {honestNote(system, ways)}
      </Text>
    </Card>
  );
}
