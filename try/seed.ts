import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { uuidv7, type Edit } from '@love/core';
import { LocalStore } from '../apps/app/src/data/local';
import { sampleYear } from '../tests/browser/fixtures';

const file = process.argv[2]!;
rmSync(file, { force: true });
const db = new DatabaseSync(file);
const random = (count: number) => new Uint8Array(randomBytes(count));
const local = await LocalStore.open(
  {
    exec: async (source) => db.exec(source),
    run: async (source, values) => void db.prepare(source).run(...values),
    all: async <Row>(source: string, values: (string | number | null)[]) => db.prepare(source).all(...values) as Row[],
  },
  { now: Date.now, randomBytes: random },
);
const now = new Date();
const year = now.getFullYear();
const month = now.toISOString().slice(0, 7);
let made = 0;
const id = () => uuidv7(Date.now() + made++, random(10));
const edits: Edit[] = sampleYear(year);
for (const [name, opening] of [['Fund', 50_000], ['Trip', 5_000], ['Bike', 1_000], ['Piano', 2_000]] as const) {
  const savingsId = id();
  edits.push({ kind: 'savings', id: savingsId, fields: { name, currency: 'CZK', opening: opening * 100, goal: 0 } });
  for (const amount of [1_000, 2_000]) edits.push({ kind: 'savings_move', id: id(), fields: { savingsId, month, minor: amount * 100, fromFreeMoney: true } });
}
await local.save(edits);
await local.setStarted();
db.close();
