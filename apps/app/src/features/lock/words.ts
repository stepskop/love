import { onComputer, type System, type UnlockWith, type Ways } from '../../data/lock';
import type { IconName } from '../../ui';

const DEVICE: Record<System, string> = { iphone: 'iPhone', ipad: 'iPad', android: 'phone', mac: 'Mac', windows: 'computer', linux: 'computer' };
const CODE: Record<System, string> = { iphone: 'passcode', ipad: 'passcode', android: 'PIN', mac: 'password', windows: 'password', linux: 'password' };
const HELLO = 'Windows Hello';

/** "iPhone" */
export const deviceName = (system: System) => DEVICE[system];
const codeOf = (system: System) => `your ${DEVICE[system]}’s ${CODE[system]}`;
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** "Face ID", or "fingerprint" on Android, where it has no name. */
export function biometricsName(system: System, { biometrics, code }: Ways): string | undefined {
  if (system === 'windows') return code ? HELLO : undefined;
  if (!biometrics) return undefined;
  if (system === 'android') return { touch: 'fingerprint', face: 'face', both: 'fingerprint, face' }[biometrics];
  return biometrics === 'face' ? 'Face ID' : 'Touch ID';
}

export const biometricsIcon = (system: System, { biometrics }: Ways): IconName => (system === 'windows' || biometrics === 'face' ? 'face' : 'fingerprint');

/** "Unlock with Face ID" */
export function unlockLabel(system: System, ways: Ways): string {
  const name = biometricsName(system, ways);
  if (system === 'android' && name) return `Unlock with your ${name === 'fingerprint, face' ? 'fingerprint or face' : name}`;
  return `Unlock with ${name ?? codeOf(system)}`;
}

/** "Use Touch ID", beside the PIN. */
export function otherWayLabel(system: System, ways: Ways): string | undefined {
  const name = biometricsName(system, ways);
  return name && (system === 'android' ? `Use your ${name === 'fingerprint, face' ? 'fingerprint or face' : name}` : `Use ${name}`);
}

/** "Use your iPhone’s passcode" */
export const codeLabel = (system: System) => (system === 'windows' ? `Use ${HELLO}` : `Use ${codeOf(system)}`);

/** What the system writes in its window. The Mac puts "Love is trying to" before it. */
export const askReason = (system: System) => (system === 'mac' ? 'show your data' : 'Unlock Love');

/** The ways to unlock on this device, the usual one first. */
export function waysToUnlock(system: System, ways: Ways): { value: UnlockWith; label: string }[] {
  const name = biometricsName(system, ways);
  const both: { value: UnlockWith; label: string }[] = [];
  if (ways.code) both.push({ value: 'device', label: system === 'windows' ? HELLO : capital(name ? `${name} or ${codeOf(system)}` : codeOf(system)) });
  if (name) both.push({ value: 'either', label: capital(`${name} or a PIN for Love`) });
  return [...both, { value: 'pin', label: 'Only a PIN for Love' }];
}

/** What is used now. It can be one that the device doesn't have any more. */
export function usedWay(wanted: UnlockWith, options: { value: UnlockWith }[]): UnlockWith {
  return options.some(({ value }) => value === wanted) ? wanted : 'pin';
}

const MINUTE = 60_000;
const ONLY_START = { value: 'start', label: 'Only when Love starts' };
const TIMES = {
  phone: [{ value: '0', label: 'Right away' }, { value: `${MINUTE}`, label: 'After 1 minute' }, { value: `${5 * MINUTE}`, label: 'After 5 minutes' }, ONLY_START],
  computer: [{ value: `${5 * MINUTE}`, label: 'After 5 minutes' }, { value: `${15 * MINUTE}`, label: 'After 15 minutes' }, { value: `${60 * MINUTE}`, label: 'After 1 hour' }, ONLY_START],
};

export const lockAgain = (system: System) =>
  onComputer(system) ? { label: 'Lock again when you don’t use Love', options: TIMES.computer } : { label: 'Lock again when you leave Love', options: TIMES.phone };
export const fromTime = (afterMs: number | undefined) => (afterMs === undefined ? 'start' : String(afterMs));
export const toTime = (value: string) => (value === 'start' ? undefined : Number(value));

/** What the lock does, and what it doesn't. */
export function honestNote(system: System, { code }: Ways): string {
  const hides = `This hides your numbers from someone ${onComputer(system) ? 'at' : 'holding'} your`;
  if (onComputer(system)) {
    const disk = { mac: ' FileVault does, if it’s on.', windows: ' BitLocker or device encryption does, if it’s on.' }[system as string] ?? '';
    return `${hides} unlocked ${DEVICE[system]}. It doesn’t encrypt them.${disk}`;
  }
  if (!code) return `${hides} ${DEVICE[system]}. Without a ${system === 'android' ? 'screen lock' : 'passcode'} nothing on it is protected.`;
  return `${hides} unlocked ${DEVICE[system]}. ${capital(codeOf(system))} is what ${system === 'android' ? 'protects' : 'encrypts'} them.`;
}

/** "in 1 minute", "in 20 seconds" */
export function inTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const [count, unit] = seconds > 60 ? [Math.ceil(seconds / 60), 'minute'] : seconds === 60 ? [1, 'minute'] : [Math.max(1, seconds), 'second'];
  return `in ${count} ${unit}${count === 1 ? '' : 's'}`;
}
