import { describe, expect, test } from 'vitest';

import { FAKTUROID_KEYS, FakeFakturoid, fakeInvoice } from './fakturoid.fake';
import { Connections, servicesAt, type NewInvoice, type SavedConnection, type Shelf } from './index';

const START = Date.UTC(2027, 0, 4, 9);
const INVOICE: NewInvoice = {
  id: '01941f29-7c00-7000-8000-000000000001',
  clientId: '11',
  issuedOn: '2027-01-04',
  dueOn: '2027-01-18',
  lines: [
    { name: 'Base pay', minor: 95_000_50 },
    { name: 'Deduction', minor: -500_05 },
  ],
};

function setUp() {
  const outside = new FakeFakturoid();
  let row: (SavedConnection & { keys: Record<string, string> }) | undefined;
  let count = 0;
  const shelf: Shelf = {
    all: async () => (row ? [{ service: 'fakturoid', saved: JSON.parse(JSON.stringify(row.saved)), refreshedAt: row.refreshedAt, lastRequests: row.lastRequests }] : []),
    keys: async () => row?.keys,
    write: async (_, connection, keys = row!.keys) => void (row = { ...connection, keys }),
    remove: async () => void (row = undefined),
    count: async () => void count++,
    counted: async () => count,
  };
  const clock = { now: START };
  const hosts = new Set<string>();
  const start = () =>
    new Connections(servicesAt(), shelf, {
      send: async (address, headers, body) => {
        const { origin, pathname, search } = new URL(address);
        hosts.add(origin);
        const [status, answer] = outside.answer({ method: body === undefined ? 'GET' : 'POST', url: pathname + search, headers, body });
        if (status === 0) throw new TypeError('fetch failed');
        return Response.json(answer, { status, headers: { 'X-RateLimit': 'default;r=0;t=25' } });
      },
      now: () => clock.now,
      wait: async () => {},
    }, { id: 'bank', get: async () => undefined });
  const it = { outside, clock, hosts, connections: start(), restart: () => (it.connections = start()), saved: () => row?.saved, shown };
  async function shown() {
    const [one] = await it.connections.list();
    if (one?.service !== 'fakturoid') throw new Error('Not connected');
    return one;
  }
  return it;
}

async function connected() {
  const it = setUp();
  await it.connections.connect('fakturoid', FAKTUROID_KEYS);
  it.outside.asked = [];
  return it;
}
type SetUp = Awaited<ReturnType<typeof connected>>;
const posts = ({ outside }: SetUp) => outside.asked.filter((one) => one === 'POST invoices.json').length;

describe('connecting', () => {
  test('gets clients and invoices, in the smallest unit', async () => {
    const it = setUp();
    it.outside.invoices = [
      fakeInvoice(1, { total: '64.8', status: 'paid' }),
      fakeInvoice(2, { total: 1234.5, status: 'overdue', custom_id: 'mine', issued_on: '2026-12-02' }),
      fakeInvoice(3, { status: 'open', currency: 'EUR', html_url: 'javascript:alert(1)' }),
      fakeInvoice(4, { document_type: 'proforma' }),
      fakeInvoice(5, { document_type: 'correction', total: '-64.8' }),
    ];
    await it.connections.connect('fakturoid', FAKTUROID_KEYS);
    const { data, requests, lastRequests } = await it.shown();
    expect([requests, lastRequests]).toEqual([5, 5]);
    expect(it.outside.asked).toEqual(['POST oauth/token', 'GET user.json', 'GET account.json', 'GET subjects.json?page=1', 'GET invoices.json?page=1']);
    expect([...it.hosts]).toEqual(['https://app.fakturoid.cz']);
    expect(data.account).toBe('Made Up');
    expect(data.cannotIssue).toBeUndefined();
    expect(data.clients).toEqual([
      { id: '12', name: 'Lumen Studio', dueInDays: 14 },
      { id: '11', name: 'Northwind s.r.o.', dueInDays: 30 },
    ]);
    expect(data.invoices.map(({ id, minor, status, currency }) => [id, minor, status, currency])).toEqual([
      ['2', 1234_50, 'sent', 'CZK'],
      ['5', -64_80, 'sent', 'CZK'],
      ['3', 1000_00, 'issued', 'EUR'],
      ['1', 64_80, 'paid', 'CZK'],
    ]);
    expect(data.invoices[0]).toEqual({
      id: '2', number: '2026-0002', clientId: '11', client: 'Northwind s.r.o.', issuedOn: '2026-12-02', dueOn: '2026-12-15',
      minor: 1234_50, currency: 'CZK', status: 'sent', loveId: 'mine', url: 'https://app.fakturoid.cz/madeup/invoices/2',
    });
    expect(data.invoices[2]!.url).toBeUndefined();
    // Neither the keys nor the token are kept with the data.
    expect(JSON.stringify(it.saved())).not.toMatch(/made-up/);
  });

  test('reads every page, and a refresh notices what was deleted', async () => {
    const it = setUp();
    it.outside.invoices = Array.from({ length: 80 }, (_, i) => fakeInvoice(i + 1));
    await it.connections.connect('fakturoid', FAKTUROID_KEYS);
    expect(it.outside.asked.filter((one) => one.startsWith('GET invoices'))).toEqual(['GET invoices.json?page=1', 'GET invoices.json?page=2', 'GET invoices.json?page=3']);
    expect((await it.shown()).data.invoices).toHaveLength(80);
    it.outside.invoices.splice(0, 50);
    it.clock.now += 60_000;
    await it.connections.refresh('fakturoid');
    // It knows the account by now.
    expect(await it.shown()).toMatchObject({ requests: 11, lastRequests: 4, data: { invoices: { length: 30 } } });
  });

  test.each([
    ['POST oauth/token', 401, /doesn’t accept this Client ID and Client Secret/],
    ['GET account.json', 402, /blocked this account/],
    ['GET invoices.json?page=1', 403, /isn’t allowed to see invoices/],
    ['GET invoices.json?page=1', 429, /Try again in 25 seconds/],
    ['GET invoices.json?page=1', 503, /doesn’t work now/],
    ['GET subjects.json?page=1', 404, /refused the request \(404\)/],
    ['GET subjects.json?page=1', 0, /can’t be reached now/],
  ])('says what to do when %s answers %i, and saves nothing', async (path, status, message) => {
    const it = setUp();
    it.outside.instead = (asked) => (asked === path ? [status, {}] : undefined);
    await expect(it.connections.connect('fakturoid', FAKTUROID_KEYS)).rejects.toThrow(message);
    expect(it.saved()).toBeUndefined();
  });

  test('never counts something that is missing as 0', async () => {
    for (const wrong of [{ total: null }, { total: '' }, { total: '1 000' }, { total: 'NaN' }, { status: 'new' }, { due_on: null }, { currency: null }, { id: '7' }]) {
      const it = setUp();
      it.outside.invoices = [fakeInvoice(1, wrong)];
      await expect(it.connections.connect('fakturoid', FAKTUROID_KEYS)).rejects.toThrow(/doesn’t understand/);
    }
  });
});

describe('issuing', () => {
  test('creates one invoice with 2 requests, and shows it without a refresh', async () => {
    const it = await connected();
    await it.connections.issue(INVOICE);
    expect(it.outside.asked).toEqual(['POST oauth/token', 'POST invoices.json']);
    expect(it.outside.created).toEqual([
      {
        custom_id: INVOICE.id,
        subject_id: 11,
        issued_on: '2027-01-04',
        due: 14,
        currency: 'CZK',
        lines: [
          { name: 'Base pay', quantity: '1', unit_price: '95000.50', vat_rate: 0 },
          { name: 'Deduction', quantity: '1', unit_price: '-500.05', vat_rate: 0 },
        ],
      },
    ]);
    const { data, requests, refreshedAt } = await it.shown();
    expect([requests, refreshedAt]).toEqual([7, START]);
    expect(data.invoices).toEqual([expect.objectContaining({ number: '2027-0001', minor: 94_500_45, status: 'issued', loveId: INVOICE.id, dueOn: '2027-01-18' })]);
  });

  test('the same one is never issued twice, also when pressed twice at once', async () => {
    const it = await connected();
    await Promise.all([it.connections.issue(INVOICE), it.connections.issue(INVOICE)]);
    await it.connections.issue(INVOICE);
    expect(it.outside.created).toHaveLength(1);
    expect(it.outside.asked).toHaveLength(2);
  });

  test.each([0, 408, 500, 504])('when the answer is lost (%i), it finds the invoice', async (status) => {
    const it = await connected();
    it.outside.loses = (asked) => (asked === 'POST invoices.json' ? status : undefined);
    await it.connections.issue(INVOICE);
    expect(it.outside.created).toHaveLength(1);
    expect(it.outside.asked.at(-1)).toBe(`GET invoices.json?custom_id=${INVOICE.id}`);
    expect((await it.shown()).data.invoices).toHaveLength(1);
  });

  test('when nothing answers any more, it says so, and looks first the next time, also after a restart and a refresh', async () => {
    const it = await connected();
    it.outside.loses = (asked) => (asked.includes('oauth') ? undefined : 0);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/isn’t known whether the invoice was issued/);
    expect(posts(it)).toBe(1);

    it.restart();
    it.outside.loses = undefined;
    // As if Fakturoid didn't list it yet.
    const [made] = it.outside.invoices.splice(0);
    it.clock.now += 60_000;
    await it.connections.refresh('fakturoid');
    it.outside.invoices.push(made!);
    await it.connections.issue(INVOICE);
    expect(posts(it)).toBe(1);
    expect(it.outside.created).toHaveLength(1);
    expect((await it.shown()).data.invoices).toHaveLength(1);
  });

  test('when Fakturoid never got it, it can be tried again', async () => {
    const it = await connected();
    it.outside.instead = (asked) => (asked === 'POST invoices.json' ? [0, {}] : undefined);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/doesn’t have this invoice yet/);
    // Nothing tried again by itself.
    expect(posts(it)).toBe(1);
    it.outside.instead = undefined;
    await it.connections.issue(INVOICE);
    expect(it.outside.created).toHaveLength(1);
  });

  test('while it can’t look for the invoice, it doesn’t issue it again', async () => {
    const it = await connected();
    it.outside.instead = (asked) => (asked.includes('oauth') ? undefined : [0, {}]);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/isn’t known/);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/can’t be reached/);
    expect(posts(it)).toBe(1);
  });

  test('says why Fakturoid refused it', async () => {
    const it = await connected();
    await expect(it.connections.issue({ ...INVOICE, clientId: '99' })).rejects.toThrow('Fakturoid refused the invoice. It says: Kontakt neexistuje.');
    it.outside.instead = (asked) => (asked === 'POST invoices.json' ? [403, {}] : undefined);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/isn’t allowed to issue/);
    expect(it.outside.created).toEqual([]);
  });

  test('refuses what isn’t complete, and accounts with VAT, without asking Fakturoid', async () => {
    const it = await connected();
    const line = { name: 'Pay', minor: 100 };
    for (const wrong of [
      undefined, null, {}, { ...INVOICE, id: 'abc' }, { ...INVOICE, clientId: '../user' }, { ...INVOICE, clientId: 11 }, { ...INVOICE, issuedOn: '2027-02-30' }, { ...INVOICE, dueOn: '2027-01-03' },
      { ...INVOICE, lines: [] }, { ...INVOICE, lines: [{ ...line, name: ' ' }] }, { ...INVOICE, lines: [{ ...line, minor: 1.5 }] }, { ...INVOICE, lines: [line, { ...line, minor: -100 }] },
    ]) {
      await expect(it.connections.issue(wrong)).rejects.toThrow(/isn’t complete|can’t be due|more than 0/);
    }
    expect(it.outside.asked).toEqual([]);

    it.outside.account.vat_mode = 'vat_payer';
    it.clock.now += 60_000;
    await it.connections.refresh('fakturoid');
    it.outside.asked = [];
    expect((await it.shown()).data.cannotIssue).toMatch(/VAT/);
    await expect(it.connections.issue(INVOICE)).rejects.toThrow(/VAT/);
    expect(it.outside.asked).toEqual([]);
  });

  test('needs a connection', async () => {
    await expect(setUp().connections.issue(INVOICE)).rejects.toThrow('Fakturoid isn’t connected. Connect it in Settings.');
  });
});
