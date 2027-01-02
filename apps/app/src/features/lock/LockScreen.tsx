import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DeviceConnection } from '../../data/connection';
import { needsPin, onComputer, PIN_LENGTH, type AppLock, type Ways } from '../../data/lock';
import { messageOf, useAccount } from '../../data/StoreProvider';
import { Button, FullSize, LockBackground, Logo, makeStyles, PinInput, space, Text, useTheme } from '../../ui';
import { ChoosePin } from './ChoosePin';
import { ForgotPin } from './ForgotPin';
import { Link } from './Link';
import { SignInAgain } from './SignInAgain';
import { biometricsIcon, inTime, otherWayLabel, unlockLabel } from './words';

type Asked = 'yes' | 'no' | 'unavailable';

interface LockScreenProps {
  connection: DeviceConnection;
  lock: AppLock;
  ways: Ways;
  /** The system's own window. */
  ask(onlyBiometrics: boolean): Promise<Asked>;
  askDevice(): Promise<Asked>;
  /** Opens that window by itself after each change, except for 0. */
  asks: number;
  onUnlocked(): void;
  /** Only where the app is already open, for changing the lock. */
  onBack?(): void;
}

const LOGO = 88;

/** Over the whole app. The logo is where it is while Love opens, so nothing jumps. */
export function LockScreen({ connection, lock, ways, ask, askDevice, asks, onUnlocked, onBack }: LockScreenProps) {
  const { server } = useAccount();
  const [step, setStep] = useState<'unlock' | 'forgot' | 'signIn' | 'choose'>('unlock');
  const [problem, setProblem] = useState<string>();
  const { system } = lock.owner;
  const byPin = needsPin(lock.now);
  const hasOther = lock.now.with === 'either' && otherWayLabel(system, ways) !== undefined;
  const back = () => setStep('unlock');

  const byOwner = async () => {
    setProblem(undefined);
    try {
      const answer = await (byPin ? ask(true) : askDevice());
      if (answer === 'yes') return onUnlocked();
      if (answer === 'unavailable') setProblem(byPin ? 'That doesn’t work now. Use your PIN.' : 'Your device can’t ask you now. Try again in a moment.');
    } catch (reason) {
      setProblem(messageOf(reason));
    }
  };
  useEffect(() => {
    if (asks > 0 && step === 'unlock' && (!byPin || hasOther)) void byOwner();
  }, [asks]);

  if (step === 'signIn') return <SignInAgain connection={connection} onBack={back} onDone={() => setStep('choose')} />;
  if (step === 'choose') {
    return (
      <ChoosePin
        system={system}
        onBack={back}
        onChosen={async (pin) => {
          await lock.change(lock.now, pin);
          onUnlocked();
        }}
      />
    );
  }
  const forgot = step === 'forgot' && <ForgotPin connection={connection} system={system} ways={ways} server={server} askDevice={askDevice} onSignIn={() => setStep('signIn')} onProven={() => setStep('choose')} onBack={back} />;
  return (
    <Frame>
      {byPin ? (
        // On a computer the box takes the place of the tiles, which would get what is typed.
        !(forgot && onComputer(system)) && (
          <Pin
            lock={lock}
            hidden={step !== 'unlock'}
            problem={problem}
            other={hasOther ? { icon: biometricsIcon(system, ways), label: otherWayLabel(system, ways)!, onPress: () => void byOwner() } : undefined}
            onRight={onUnlocked}
            onForgot={() => setStep('forgot')}
            onBack={onBack}
          />
        )
      ) : (
        <ByOwner label={unlockLabel(system, ways)} problem={problem} onPress={() => void byOwner()} />
      )}
      {forgot}
    </Frame>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      {/* Not in the one with the padding: phones leave the padding out of 100%, and the app would be seen under it. */}
      <LockBackground />
      <View style={[styles.inside, { paddingTop: top, paddingBottom: bottom }]}>{children}</View>
    </View>
  );
}

function ByOwner({ label, problem, onPress }: { label: string; problem?: string; onPress(): void }) {
  const styles = useStyles();
  const { scale } = useTheme();
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={styles.middle}>
        <Logo size={LOGO / scale} />
      </View>
      {/* Not in the way of the logo, which stays in the middle. */}
      <View style={styles.under}>
        <Text type="heading" aria-level={1} style={styles.centered}>
          Love is locked
        </Text>
        <View>
          <Button label={label} look="main" onPress={onPress} />
        </View>
        {problem !== undefined && (
          <Text role="alert" style={styles.centered}>
            {problem}
          </Text>
        )}
      </View>
    </View>
  );
}

interface PinProps {
  lock: AppLock;
  /** Something is over it. */
  hidden: boolean;
  problem?: string;
  other?: { icon: ReturnType<typeof biometricsIcon>; label: string; onPress(): void };
  onRight(): void;
  onForgot(): void;
  onBack?(): void;
}

function Pin({ lock, hidden, problem, other, onRight, onForgot, onBack }: PinProps) {
  const styles = useStyles();
  const computer = onComputer(lock.owner.system);
  const [pin, setPin] = useState('');
  const [wrong, setWrong] = useState<string>();
  const wait = useWait(lock);
  const trying = useRef(false);

  const type = async (next: string) => {
    if (trying.current) return;
    setWrong(undefined);
    setPin(next);
    if (next.length < PIN_LENGTH) return;
    trying.current = true;
    try {
      const tried = await lock.tryPin(next);
      if (tried.kind === 'right') return onRight();
      setPin('');
      if (tried.kind === 'wrong') setWrong(`Wrong PIN, ${tried.left} ${tried.left === 1 ? 'try' : 'tries'} left`);
      else wait.look();
    } catch (reason) {
      setPin('');
      setWrong(messageOf(reason)); // Such as a keychain that wasn't allowed.
    } finally {
      trying.current = false;
    }
  };
  const waiting = wait.ms > 0;
  return (
    <FullSize>
      <View style={styles.pin} aria-hidden={hidden}>
        <Logo size={computer ? 72 : 64} />
        <View style={styles.group}>
          <Text type="heading" aria-level={1}>
            Enter your PIN
          </Text>
          <PinInput
            blurred
            label="PIN"
            length={PIN_LENGTH}
            value={pin}
            onChange={(next) => void type(next)}
            disabled={waiting || hidden}
            wrong={waiting || wrong !== undefined}
            message={waiting ? `Too many wrong PINs. Try again ${inTime(wait.ms)}.` : (wrong ?? problem)}
            other={other}
          />
        </View>
        <View style={styles.links}>
          <Link label="Forgot your PIN?" onPress={onForgot} />
          {onBack && <Link label="Cancel" onPress={onBack} />}
        </View>
      </View>
    </FullSize>
  );
}

/** Counts down after too many wrong PINs. */
function useWait(lock: AppLock) {
  const [ms, setMs] = useState(() => lock.waitMs());
  const look = () => setMs(lock.waitMs());
  const waiting = ms > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(look, 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  return { ms, look };
}

const useStyles = makeStyles(({ scale }) => ({
  screen: { flex: 1 },
  inside: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  under: { position: 'absolute', top: '50%', left: 0, right: 0, alignItems: 'center', gap: space[16], paddingHorizontal: space[16], paddingTop: (LOGO / 2 + 28) / scale },
  centered: { textAlign: 'center' },
  pin: { alignItems: 'center', gap: space[20] },
  group: { alignItems: 'center', gap: space[16] },
  links: { flexDirection: 'row', gap: space[20] },
}));
