/**
 * Makes a UUIDv7, which sorts by time. The time and the random bytes are passed in, because core
 * reads neither the clock nor the system.
 */
export function uuidv7(time: number, random: Uint8Array): string {
  if (random.length < 10) throw new Error('uuidv7 needs 10 random bytes');
  const hex = (n: number, length: number) => n.toString(16).padStart(length, '0');
  const tail = Array.from(random.subarray(0, 10), (byte, i) => {
    if (i === 0) return hex(0x70 | (byte & 0x0f), 2); // version 7
    if (i === 2) return hex(0x80 | (byte & 0x3f), 2); // variant
    return hex(byte, 2);
  }).join('');
  const all = hex(time, 12) + tail;
  return [all.slice(0, 8), all.slice(8, 12), all.slice(12, 16), all.slice(16, 20), all.slice(20)].join('-');
}
