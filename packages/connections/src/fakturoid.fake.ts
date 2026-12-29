// For tests. A made-up Fakturoid, because an invoice in the real one is a real document.

/** What the person copies from Fakturoid. Made up. */
export const FAKTUROID_KEYS = { id: 'made-up-id', secret: 'made-up-client-secret', email: 'made-up@example.com' };
const ACCOUNT = 'accounts/madeup';
const PAGE = 40;

type Fields = Record<string, unknown>;
interface Asked {
  method: string;
  /** With the part after the "?". */
  url: string;
  headers: Record<string, string | undefined>;
  body?: string;
}

export const fakeInvoice = (id: number, fields: Fields = {}): Fields => ({
  id,
  custom_id: null,
  document_type: 'invoice',
  number: `2026-${String(id).padStart(4, '0')}`,
  subject_id: 11,
  client_name: 'Northwind s.r.o.',
  status: 'sent',
  issued_on: '2026-12-01',
  due_on: '2026-12-15',
  currency: 'CZK',
  total: '1000.0',
  html_url: `https://app.fakturoid.cz/madeup/invoices/${id}`,
  ...fields,
});

export class FakeFakturoid {
  /** Every request, also the refused ones: "GET invoices.json?page=1" */
  asked: string[] = [];
  /** Answers instead of Fakturoid when it returns something. */
  instead: ((asked: string) => [status: number, body: unknown] | undefined) | undefined;
  /** After it did what it was asked, the answer is lost: this status comes instead. */
  loses: ((asked: string) => number | undefined) | undefined;
  account: Fields = { name: 'Made Up', vat_mode: 'non_vat_payer', due: 14, currency: 'CZK' };
  subjects: Fields[] = [
    { id: 12, name: 'Lumen Studio', type: 'customer', due: null },
    { id: 11, name: 'Northwind s.r.o.', type: 'customer', due: 30 },
    { id: 13, name: 'Office rental company', type: 'supplier', due: null },
  ];
  invoices: Fields[] = [];
  /** What was sent to issue them. */
  created: Fields[] = [];
  #next = 1;

  answer({ method, url, headers, body }: Asked): [status: number, body: unknown] {
    const path = url.replace(/^\/api\/v3\//, '');
    const short = `${method} ${path.replace(`${ACCOUNT}/`, '')}`;
    this.asked.push(short);
    const other = this.instead?.(short);
    if (other) return other;
    const right = this.#right(method, path, headers, body);
    const lost = this.loses?.(short);
    return lost === undefined ? right : [lost, {}];
  }

  #right(method: string, path: string, headers: Asked['headers'], body?: string): [number, unknown] {
    const find = (name: string) => Object.entries(headers).find(([one]) => one.toLowerCase() === name)?.[1];
    if (!/^\S+ \(\S+@\S+\)$/.test(find('user-agent') ?? '')) return [400, { error: 'invalid_request', error_description: 'Required header "User-Agent" is missing' }];
    if (path === 'oauth/token') {
      const accepted = `Basic ${btoa(`${FAKTUROID_KEYS.id}:${FAKTUROID_KEYS.secret}`)}`;
      if (method !== 'POST' || JSON.parse(body ?? '{}').grant_type !== 'client_credentials') return [400, { error: 'invalid_request' }];
      return find('authorization') === accepted ? [200, { access_token: 'made-up-token', token_type: 'Bearer', expires_in: 7200 }] : [401, { error: 'invalid_client' }];
    }
    if (find('authorization') !== 'Bearer made-up-token') return [401, {}];
    const { pathname, searchParams } = new URL(path, 'http://fakturoid/');
    const page = (all: Fields[]) => all.slice((Number(searchParams.get('page') ?? 1) - 1) * PAGE).slice(0, PAGE);
    const customId = searchParams.get('custom_id');
    switch (`${method} ${pathname.slice(1)}`) {
      case 'GET user.json':
        return [200, { id: 1, email: FAKTUROID_KEYS.email, default_account: 'madeup', accounts: [{ slug: 'other', name: 'Other' }, { slug: 'madeup', name: 'Made Up' }] }];
      case `GET ${ACCOUNT}/account.json`:
        return [200, this.account];
      case `GET ${ACCOUNT}/subjects.json`:
        return [200, page(this.subjects)];
      case `GET ${ACCOUNT}/invoices.json`:
        return [200, page(this.invoices.filter((one) => customId === null || one.custom_id === customId))];
      case `POST ${ACCOUNT}/invoices.json`:
        return this.#create(JSON.parse(body!));
      default:
        return [404, {}];
    }
  }

  #create(sent: Fields): [number, unknown] {
    const client = this.subjects.find(({ id }) => id === sent.subject_id);
    if (!client) return [422, { errors: { subject_id: ['Kontakt neexistuje.'] } }];
    this.created.push(sent);
    const lines = sent.lines as { quantity: string; unit_price: string }[];
    const total = lines.reduce((sum, { quantity, unit_price }) => sum + Number(quantity) * Number(unit_price), 0);
    const due = new Date(Date.parse(sent.issued_on as string) + (sent.due as number) * 86_400_000).toISOString().slice(0, 10);
    const id = 100 + this.#next;
    const number = `${(sent.issued_on as string).slice(0, 4)}-${String(this.#next++).padStart(4, '0')}`;
    const made = fakeInvoice(id, { ...sent, number, client_name: client.name, status: 'open', due_on: due, total: String(total) });
    this.invoices.unshift(made);
    return [201, made];
  }
}
