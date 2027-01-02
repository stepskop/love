import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { uuidv7, type Edit } from '@love/core';
import { sampleYear, seed } from '../tests/browser/fixtures';
import setup from '../tests/postgres';
import { TestServer } from '../tests/server';

await setup();
const server = await TestServer.start();
const edits = sampleYear(new Date().getFullYear());
await seed(server, edits);
// A long history, like after weeks of use.
const some = edits.filter(({ kind }) => kind === 'spending_item');
for (let i = 0; i < 60; i++) await seed(server, some.map((edit) => ({ ...edit, fields: { ...edit.fields, name: `${(edit.fields as { name: string }).name}` } })) as Edit[]);
writeFileSync('/tmp/server-url', server.url);
// Another device that changes something all the time.
let n = 0;
setInterval(() => void seed(server, [{ kind: 'spending_item', id: uuidv7(Date.now(), randomBytes(10)), fields: { ...some[0]!.fields, name: `Other ${n++}` } } as Edit]).catch(console.error), 4_000);
