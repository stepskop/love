import httpProxy from '@fastify/http-proxy';
import fastifyStatic from '@fastify/static';
import type { components } from '@love/api-client';
import { isServiceId, ServiceError, type ServiceId } from '@love/connections';
import { MOST_AT_ONCE } from '@love/core';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';

import { SESSION_DAYS, type Accounts, type Session } from './accounts';
import { BadRequest, checkBackup, checkChanges, checkEdits, checkKind, checkSeq, uuid } from './check';
import type { ConnectedServices } from './connected';
import type { Store } from './store';

type Answers = components['schemas'];

declare module 'fastify' {
  interface FastifyRequest {
    /** Who asks. Missing only in routes that are open to everyone. */
    session: Session;
  }
  interface FastifyContextConfig {
    /** Works without signing in. */
    everyone?: boolean;
  }
}

/** Far more than ten years of data. */
const LARGEST_BACKUP = 100 * 1024 * 1024;

interface Options {
  store: Store;
  accounts: Accounts;
  services: ConnectedServices;
  /** The folder with the web build, or the address of Expo's development server. */
  web: { folder: string } | { address: string };
}

export async function createApp({ store, accounts, services, web }: Options): Promise<FastifyInstance> {
  // 10 MB is enough for the most changes of the largest size.
  const app = Fastify({ bodyLimit: 10 * 1024 * 1024, logger: { level: 'warn' } });

  app.setErrorHandler<Error & { statusCode?: number }>((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    const message = status >= 500 ? 'The server could not do this. Its log says why.' : error.message;
    return reply.code(status).send({ message } satisfies Answers['Error']);
  });

  await app.register(async (api) => {
    api.addHook('onRequest', async (request, reply) => {
      refuseOtherWebsites(request);
      reply.header('Cache-Control', 'no-store');
      if (request.routeOptions.config.everyone) return;
      const { token, cookie } = tokenOf(request);
      const session = await accounts.find(token);
      if (!session) throw Object.assign(new BadRequest('Sign in to continue.'), { statusCode: 401 });
      request.session = session;
      if (cookie && session.renewed) setCookie(request, reply, token!);
    });
    api.setNotFoundHandler((_, reply) =>
      reply.code(404).send({ message: 'This address doesn’t exist. The app and the server may be different versions.' }),
    );

    const everyone = { config: { everyone: true }, bodyLimit: 10 * 1024 };
    api.get('/server', everyone, async (): Promise<Answers['Server']> => ({ name: 'Love', signUp: await accounts.signUpFor() }));
    const start = (signIn: (input: unknown) => Promise<Session & { token: string }>) =>
      async (request: FastifyRequest, reply: FastifyReply): Promise<Answers['NewSession']> => {
        const { userId: id, email, admin, token } = await signIn(request.body);
        // The apps keep the token themselves. In a browser no script should ever see it.
        if ((request.body as Answers['SignIn']).device) return { id, email, admin, token };
        setCookie(request, reply, token);
        return { id, email, admin };
      };
    api.post('/account', everyone, start((input) => accounts.signUp(input)));
    api.post('/session', everyone, start((input) => accounts.signIn(input)));
    api.get('/session', async ({ session }): Promise<Answers['Session']> => ({ id: session.userId, email: session.email, admin: session.admin }));
    api.get<{ Params: { code: string } }>('/invites/:code', everyone, async ({ params }): Promise<Answers['InviteFor']> => accounts.invite(params.code));
    api.delete('/session', async (request, reply) => {
      await accounts.signOut(tokenOf(request).token!);
      setCookie(request, reply, undefined);
      return reply.code(204).send();
    });

    api.post('/delete-data', { bodyLimit: 10 * 1024 }, async (request, reply) => {
      await accounts.deleteData(request.session, request.body);
      setCookie(request, reply, undefined);
      return reply.code(204).send();
    });

    // For phones and the desktop app, which keep their own copy of the data.
    api.get<{ Querystring: { after?: string } }>('/changes', async ({ session, query }): Promise<Answers['FetchedChanges']> =>
      store.after(session.userId, checkSeq(query.after), MOST_AT_ONCE),
    );
    api.post('/changes', async ({ session, body }): Promise<Answers['AcceptedChanges']> => ({
      changes: await store.append(session.userId, checkChanges(body)),
    }));

    // For the browser.
    api.post('/backup', { bodyLimit: LARGEST_BACKUP }, async ({ session, body }): Promise<Answers['State']> => {
      await store.restore(session.userId, checkBackup(body));
      return { seq: await store.lastSeq(session.userId) };
    });
    api.get('/state', async ({ session }): Promise<Answers['State']> => ({ seq: await store.lastSeq(session.userId) }));
    api.get<{ Params: { kind: string }; Querystring: { deleted?: string } }>(
      '/objects/:kind',
      async ({ session, params, query }): Promise<Answers['ObjectList']> => ({
        objects: await store.list(session.userId, checkKind(params.kind), query.deleted === 'true'),
      }),
    );
    api.get<{ Params: { kind: string; id: string } }>(
      '/objects/:kind/:id/history',
      async ({ session, params }): Promise<Answers['History']> => ({
        values: await store.history(session.userId, checkKind(params.kind), uuid(params.id, 'id')),
      }),
    );
    api.post('/edits', async ({ session, body }): Promise<Answers['State']> => {
      const { editId, edits } = checkEdits(body);
      await store.save(session.userId, editId, edits);
      return { seq: await store.lastSeq(session.userId) };
    });

    // Outside services, such as Trading 212. The keys come in and never go out.
    const connected = async (userId: string): Promise<Answers['ConnectionList']> => ({ canConnect: services.canConnect, connections: await services.of(userId).list(), returns: await services.returnsOf(userId).list() });
    const refused = (error: unknown) => (error instanceof ServiceError ? Object.assign(new BadRequest(error.message), { statusCode: 422 }) : error);
    /** Then answers with all of them, so that nobody has to ask again. */
    const changing = (change: (userId: string, service: ServiceId, body: unknown) => Promise<void>) =>
      async ({ session, params, body }: FastifyRequest<{ Params: { service: string } }>): Promise<Answers['ConnectionList']> => {
        if (!isServiceId(params.service)) throw new BadRequest('This server doesn’t know that service. Update the server.');
        try {
          await change(session.userId, params.service, body);
        } catch (error) {
          throw refused(error);
        }
        return connected(session.userId);
      };
    api.get('/connections', async ({ session }) => connected(session.userId));
    api.put('/connections/:service', { bodyLimit: 10 * 1024 }, changing(async (userId, service, body) => {
      if (!services.canConnect) throw new ServiceError('This server can’t keep keys safely yet. Whoever runs it has to set KEY_FILE, see its README.');
      await services.of(userId).connect(service, (body as Partial<Answers['ConnectKeys']> | null)?.keys);
    }));
    api.post('/connections/:service/refresh', changing((userId, service) => services.of(userId).refresh(service)));
    api.delete('/connections/:service', changing((userId, service) => services.of(userId).disconnect(service)));
    api.post('/returns', async ({ session, body }) => {
      const { currency, symbols } = (body ?? {}) as Partial<Answers['Instruments']>;
      try {
        await services.returnsOf(session.userId).update(currency, symbols);
      } catch (error) {
        throw refused(error);
      }
      return connected(session.userId);
    });
    api.get<{ Querystring: { search?: string } }>('/instruments', async ({ session, query }): Promise<Answers['FoundInstruments']> => {
      try {
        return { found: await services.returnsOf(session.userId).search(query.search) };
      } catch (error) {
        throw refused(error);
      }
    });

    await api.register(async (admin) => {
      admin.addHook('preHandler', async ({ session }) => {
        if (!session.admin) throw Object.assign(new BadRequest('Only the admin of this server can do this.'), { statusCode: 403 });
      });
      /** Then answers with everyone, so that nobody has to ask again. */
      const changingPeople = <Params>(change: (request: FastifyRequest<{ Params: Params }>) => Promise<string | void>) =>
        async (request: FastifyRequest<{ Params: Params }>): Promise<Answers['People']> => {
          const added = await change(request);
          return { ...(await accounts.people()), ...(added && { added }) };
        };
      type OfUser = { Params: { id: string } };
      type OfInvite = { Params: { code: string } };
      admin.get('/', async () => accounts.people());
      admin.post('/users', changingPeople(({ body }) => accounts.addUser(body)));
      admin.put<OfUser>('/users/:id/password', changingPeople((request) => accounts.changePassword(uuid(request.params.id, 'id'), request.body, tokenOf(request).token!)));
      admin.delete<OfUser>('/users/:id', changingPeople(({ params }) => accounts.deleteUser(uuid(params.id, 'id'))));
      admin.post('/invites', changingPeople(({ body }) => accounts.addInvite(body)));
      admin.delete<OfInvite>('/invites/:code', changingPeople(({ params }) => accounts.removeInvite(params.code, true)));
      admin.put<OfInvite>('/invites/:code', changingPeople(({ params }) => accounts.removeInvite(params.code, false)));
    }, { prefix: '/admin' });
  }, { prefix: '/api/v1' });

  if ('address' in web) {
    await app.register(httpProxy, {
      upstream: web.address,
      websocket: true,
      // Expo refuses live updates that come from another address than its own.
      replyOptions: { rewriteRequestHeaders: (_, headers) => ({ ...headers, ...(headers.origin && { origin: web.address }) }) },
    });
  } else {
    await app.register(fastifyStatic, {
      root: web.folder,
      cacheControl: false,
      // pnpm keeps packages in a folder named .pnpm, and the fonts are built into a folder of that name.
      dotfiles: 'allow',
      setHeaders: (reply, path) => {
        // The names of these files contain a hash of the contents, so they never change.
        const fixed = /[\\/](_expo[\\/]static|assets)[\\/]/.test(path.slice(web.folder.length));
        reply.header('Cache-Control', fixed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    // The app's own addresses, such as /income, all start with the same page.
    app.setNotFoundHandler((request, reply) => {
      const isPage = request.method === 'GET' && !request.url.startsWith('/api/') && !/\.\w+$/.test(request.url.split('?')[0]!);
      return isPage ? reply.sendFile('index.html') : reply.code(404).send({ message: 'This address doesn’t exist' });
    });
  }
  return app;
}

const COOKIE = 'love_session';

/** The apps send the token themselves, and browsers send the cookie. */
function tokenOf({ headers }: FastifyRequest): { token?: string; cookie: boolean } {
  const sent = headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (sent) return { token: sent, cookie: false };
  const cookies = (headers.cookie ?? '').split('; ');
  return { token: cookies.find((cookie) => cookie.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1), cookie: true };
}

/** Keeps the token in a cookie that no script can read and no other website can use. Without a token it is removed. */
function setCookie(request: FastifyRequest, reply: FastifyReply, token: string | undefined) {
  // A home server is often plain http, and there a browser refuses a cookie that is only for https.
  const https = request.protocol === 'https' || request.headers['x-forwarded-proto'] === 'https';
  const lasts = token ? SESSION_DAYS * 24 * 60 * 60 : 0;
  reply.header('Set-Cookie', `${COOKIE}=${token ?? ''}; Path=/api; Max-Age=${lasts}; HttpOnly; SameSite=Strict${https ? '; Secure' : ''}`);
}

/** Refuses changes sent by another website that is open in the same browser. Only browsers send these headers. */
function refuseOtherWebsites({ method, headers }: FastifyRequest) {
  if (method === 'GET' || method === 'HEAD') return;
  const site = headers['sec-fetch-site'];
  const same = site
    ? site === 'same-origin' || site === 'none'
    : !headers.origin || URL.parse(headers.origin)?.host === headers.host;
  if (!same) throw Object.assign(new BadRequest('Requests from other websites are not allowed'), { statusCode: 403 });
}
