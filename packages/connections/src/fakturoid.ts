// The API of Fakturoid, version 3. It is described at https://www.fakturoid.cz/api/v3.
import { isDate, type IsoDate } from '@love/core';

import { reading } from './read';
import { ServiceError, type InvoicingService, type Keys, type NewInvoice, type Tools } from './service';

export const FAKTUROID = 'https://app.fakturoid.cz';
const API = '/api/v3';
const { amount, list, object, text, unreadable } = reading('Fakturoid');

/** Fakturoid sends lists in pages of this size. */
const PAGE = 40;
/** Ends the search if the next page never stops coming. 12 000 invoices. */
const MOST_PAGES = 300;
/** When neither the client nor the account says how many days there are to pay. */
const DUE_IN_DAYS = 14;
const DAY_MS = 24 * 60 * 60_000;

/** What the app shows of an account at Fakturoid. */
export interface Invoicing {
  /** The name on the invoices. */
  account: string;
  /** Why Love can't issue invoices for this account. */
  cannotIssue?: string;
  /** Sorted by name. */
  clients: Client[];
  /** The newest first. Without drafts of payments, such as proforma invoices. */
  invoices: Invoice[];
}

export interface Client {
  id: string;
  name: string;
  /** How many days there are to pay. */
  dueInDays: number;
}

export interface Invoice {
  id: string;
  /** "2027-0003" */
  number: string;
  clientId: string;
  client: string;
  issuedOn: IsoDate;
  dueOn: IsoDate;
  /** In the smallest unit. With VAT, if there is any. Negative for a credit note. */
  minor: number;
  currency: string;
  /** `issued` wasn't sent to the client yet. Whether an unpaid one is late depends on the day, so it isn't here. */
  status: 'issued' | 'sent' | 'paid' | 'cancelled' | 'uncollectible';
  /** The id that Love gave it. Missing for invoices from elsewhere. */
  loveId?: string;
  /** Where to open it. */
  url?: string;
}

interface Saved {
  /** The part of the address that belongs to the account. */
  slug: string;
  account: string;
  vatMode: string;
  clients: Client[];
  invoices: Invoice[];
  /** Ids of invoices that may have been issued, because no answer came. They are looked for before trying again. */
  tried?: string[];
}

const STATUS: Record<string, Invoice['status']> = { open: 'issued', sent: 'sent', overdue: 'sent', paid: 'paid', cancelled: 'cancelled', uncollectible: 'uncollectible' };
/** The other ones, such as `proforma`, ask for money that an invoice asks for again. */
const COUNTED = new Set(['invoice', 'final_invoice', 'correction']);

export const fakturoid = (address: string): InvoicingService<Saved, Invoicing> => ({
  name: 'Fakturoid',
  keys: ['id', 'secret', 'email'],
  refreshEveryMs: 5_000,

  async refresh(keys, before, tools) {
    const { get } = await signIn(address, keys, tools);
    const slug = before?.slug ?? slugOf(await get('user.json'));
    const inAccount = `accounts/${slug}`;
    const account = object(await get(`${inAccount}/account.json`));
    const accountDue = days(account.due) ?? DUE_IN_DAYS;
    const clients = await fetchAll(get, `${inAccount}/subjects.json`, (one) => toClient(one, accountDue));
    // All of them each time: there is no way to ask which ones were deleted.
    const invoices = await fetchAll(get, `${inAccount}/invoices.json`, toInvoice);
    return { slug, account: text(account.name), vatMode: text(account.vat_mode), clients, invoices, ...(before?.tried && { tried: before.tried }) };
  },

  show: ({ account, vatMode, clients, invoices }) => ({
    account,
    ...(cannotIssue(vatMode) && { cannotIssue: cannotIssue(vatMode) }),
    clients: [...clients].sort((a, b) => a.name.localeCompare(b.name)),
    invoices: [...invoices].sort((a, b) => compare(b.issuedOn, a.issuedOn) || compare(b.number, a.number)),
  }),

  async issue(keys, before, invoice, tools, keep) {
    const { id } = invoice;
    if (before.invoices.some(({ loveId }) => loveId === id)) return before;
    const refused = cannotIssue(before.vatMode);
    if (refused) throw new ServiceError(refused);

    const { get, post } = await signIn(address, keys, tools);
    const path = `accounts/${before.slug}/invoices.json`;
    const find = async () => (await readAll(await get(path, { custom_id: id }), toInvoice)).find(({ loveId }) => loveId === id);
    const added = (found: Invoice): Saved => ({
      ...before,
      invoices: [...before.invoices.filter((one) => one.id !== found.id), found],
      tried: (before.tried ?? []).filter((one) => one !== id),
    });

    // Written down before it is sent, so that nothing can make Love forget that it may have been issued.
    if (before.tried?.includes(id)) {
      const found = await find();
      if (found) return added(found);
    } else await keep({ ...before, tried: [...(before.tried ?? []), id] });

    const issued = await post(path, toBody(invoice));
    if (issued) return added(issued);

    // No answer, or one that says nothing. It may have been issued all the same.
    let found: Invoice | undefined;
    try {
      found = await find();
    } catch {
      throw new ServiceError('Fakturoid didn’t answer, so it isn’t known whether the invoice was issued. Look in Fakturoid, or try again here later. Love looks for it first, so it isn’t issued twice.');
    }
    if (found) return added(found);
    throw new ServiceError('Fakturoid didn’t answer, and doesn’t have this invoice yet. Try again in a few minutes. Love looks for it first, so it isn’t issued twice.');
  },
});

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Love doesn't know VAT, and an invoice without it would be wrong. */
const cannotIssue = (vatMode: string) =>
  vatMode === 'vat_payer' ? 'Love can’t issue invoices with VAT yet. Issue them in Fakturoid, and they show up here after a refresh.' : undefined;

type Get = (path: string, query?: Record<string, string>) => Promise<unknown>;

/** Without a stored token: it lasts two hours, and would have to be kept as safely as the keys. */
async function signIn(address: string, { id, secret, email }: Keys, { send }: Tools) {
  // Fakturoid refuses requests that don't say who to write to when an app misbehaves.
  const common = { Accept: 'application/json', 'User-Agent': `Love (${email})` };
  const answer = await send(
    `${address}${API}/oauth/token`,
    { ...common, Authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'Content-Type': 'application/json' },
    JSON.stringify({ grant_type: 'client_credentials' }),
  );
  if ([400, 401, 403].includes(answer.status)) {
    throw new ServiceError('Fakturoid doesn’t accept this Client ID and Client Secret. Copy both again from your user account in Fakturoid’s settings.');
  }
  if (!answer.ok) throw problemOf(answer);
  const headers = { ...common, Authorization: `Bearer ${text(object(await json(answer)).access_token)}` };
  const get: Get = async (path, query) => {
    const response = await send(`${address}${API}/${path}${query ? `?${new URLSearchParams(query)}` : ''}`, headers);
    if (!response.ok) throw problemOf(response);
    return json(response);
  };
  return {
    get,
    /** The issued invoice, or undefined when nobody knows whether there is one. Fails only when there surely isn't. */
    async post(path: string, body: unknown): Promise<Invoice | undefined> {
      let response: Response;
      try {
        response = await send(`${address}${API}/${path}`, { ...headers, 'Content-Type': 'application/json' }, JSON.stringify(body));
      } catch {
        return undefined;
      }
      if (response.status === 422) throw new ServiceError(`Fakturoid refused the invoice. ${await reasonsIn(response)}`);
      if (response.status === 403) throw new ServiceError('This Fakturoid user isn’t allowed to issue invoices. Change it in Fakturoid, under Settings and Users.');
      if (response.status >= 400 && response.status < 500 && response.status !== 408) throw problemOf(response);
      if (!response.ok) return undefined;
      return json(response).then((one) => toInvoice(object(one))).catch(() => undefined);
    },
  };
}

const json = (response: Response): Promise<unknown> =>
  response.json().catch(() => {
    throw unreadable();
  });

/** Every page of a list. */
async function fetchAll<T extends { id: string }>(get: Get, path: string, read: (one: Record<string, unknown>) => T | undefined): Promise<T[]> {
  // Something new can move the others to the next page while they are read. So one can come twice, but none is missed.
  const all = new Map<string, T>();
  for (let page = 1; page <= MOST_PAGES; page++) {
    const body = list(await get(path, { page: String(page) }));
    for (const one of readAll(body, read)) all.set(one.id, one);
    if (body.length < PAGE) return [...all.values()];
  }
  throw new ServiceError('There is more in Fakturoid than Love can read.');
}

const readAll = <T>(body: unknown, read: (one: Record<string, unknown>) => T | undefined): T[] => list(body).flatMap((one) => read(object(one)) ?? []);

/** The account that the person works in. Someone can have access to several. */
function slugOf(user: unknown): string {
  const { default_account: usual, accounts } = object(user);
  const slugs = list(accounts).map((one) => text(object(one).slug));
  const slug = slugs.find((one) => one === usual) ?? slugs[0];
  if (slug === undefined) throw new ServiceError('This Fakturoid user has no account with invoices.');
  if (!/^[\w-]+$/.test(slug)) throw unreadable();
  return slug;
}

function toClient({ id, name, type, due }: Record<string, unknown>, accountDue: number): Client | undefined {
  if (type === 'supplier') return undefined;
  return { id: number(id), name: text(name), dueInDays: days(due) ?? accountDue };
}

function toInvoice(one: Record<string, unknown>): Invoice | undefined {
  if (!COUNTED.has(text(one.document_type))) return undefined;
  const status = STATUS[text(one.status)];
  if (!status || !isDate(one.issued_on) || !isDate(one.due_on)) throw unreadable();
  const { custom_id: loveId, html_url: url } = one;
  return {
    id: number(one.id),
    number: text(one.number),
    clientId: number(one.subject_id),
    client: text(one.client_name),
    issuedOn: one.issued_on,
    dueOn: one.due_on,
    minor: decimal(one.total),
    currency: text(one.currency),
    status,
    ...(typeof loveId === 'string' && loveId !== '' && { loveId }),
    // It is opened when pressed, so nothing else than a web page.
    ...(typeof url === 'string' && url.startsWith('https://') && { url }),
  };
}

const toBody = ({ id, clientId, issuedOn, dueOn, lines }: NewInvoice) => ({
  custom_id: id,
  subject_id: Number(clientId),
  issued_on: issuedOn,
  due: (Date.parse(dueOn) - Date.parse(issuedOn)) / DAY_MS,
  currency: 'CZK',
  lines: lines.map(({ name, minor }) => ({ name, quantity: '1', unit_price: inUnits(minor), vat_rate: 0 })),
});

/** 123450 is "1234.50". Works on the digits, so no float is involved. */
function inUnits(minor: number): string {
  const digits = String(Math.abs(minor)).padStart(3, '0');
  return `${minor < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** Amounts come as text, such as "64.8". */
function decimal(value: unknown): number {
  if (typeof value === 'string' && !/^-?\d+(\.\d+)?$/.test(value)) throw unreadable();
  return amount(typeof value === 'string' ? Number(value) : value);
}

function number(value: unknown): string {
  if (!Number.isSafeInteger(value)) throw unreadable();
  return String(value);
}

const days = (value: unknown): number | undefined => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : undefined);

/** `{"errors": {"lines": ["…"]}}`, in Fakturoid's own words. */
async function reasonsIn(response: Response): Promise<string> {
  const body = (await response.json().catch(() => undefined)) as { errors?: unknown } | undefined;
  const { errors } = body ?? {};
  const all = typeof errors === 'object' && errors !== null ? Object.values(errors).flat().filter((one) => typeof one === 'string') : [];
  return all.length > 0 ? `It says: ${all.join(' ').slice(0, 300)}` : 'Check its client, dates and items.';
}

function problemOf({ status, headers }: Response): ServiceError {
  switch (status) {
    case 401:
      return new ServiceError('Fakturoid doesn’t accept the key any more. Disconnect Fakturoid in Settings, and connect it again.');
    case 402:
      return new ServiceError('Fakturoid blocked this account. Sign in to Fakturoid to see why.');
    case 403:
      return new ServiceError('This Fakturoid user isn’t allowed to see invoices and clients. Change it in Fakturoid, under Settings and Users.');
    case 429: {
      // "default;r=0;t=25" is no request left for 25 seconds.
      const seconds = Number(/\bt=(\d+)/.exec(headers.get('x-ratelimit') ?? '')?.[1]);
      return new ServiceError(`Fakturoid got too many requests. Try again in ${seconds > 1 ? `${seconds} seconds` : 'a minute'}.`);
    }
    default:
      return new ServiceError(status >= 500 || status === 408 ? 'Fakturoid doesn’t work now. Try again later.' : `Fakturoid refused the request (${status}). Love may need an update.`);
  }
}
