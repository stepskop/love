import httpProxy from '@fastify/http-proxy';
import fastifyStatic from '@fastify/static';
import type { components } from '@love/api-client';
import { MOST_AT_ONCE } from '@love/core';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';

import { BadRequest, checkChanges, checkEdits, checkKind, checkSeq, uuid } from './check';
import type { Store } from './store';

type Answers = components['schemas'];

interface Options {
  store: Store;
  /** There is no sign-in yet, so everyone who can reach the server shares this one account. */
  userId: string;
  /** The folder with the web build, or the address of Expo's development server. */
  web: { folder: string } | { address: string };
}

export async function createApp({ store, userId, web }: Options): Promise<FastifyInstance> {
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
    });
    api.setNotFoundHandler((_, reply) =>
      reply.code(404).send({ message: 'This address doesn’t exist. The app and the server may be different versions.' }),
    );

    // For phones and the desktop app, which keep their own copy of the data.
    api.get<{ Querystring: { after?: string } }>('/changes', async ({ query }): Promise<Answers['FetchedChanges']> =>
      store.after(userId, checkSeq(query.after), MOST_AT_ONCE),
    );
    api.post('/changes', async ({ body }): Promise<Answers['AcceptedChanges']> => ({
      changes: await store.append(userId, checkChanges(body)),
    }));

    // For the browser.
    api.get('/state', async (): Promise<Answers['State']> => ({ seq: await store.lastSeq(userId) }));
    api.get<{ Params: { kind: string }; Querystring: { deleted?: string } }>(
      '/objects/:kind',
      async ({ params, query }): Promise<Answers['ObjectList']> => ({
        objects: await store.list(userId, checkKind(params.kind), query.deleted === 'true'),
      }),
    );
    api.get<{ Params: { kind: string; id: string } }>(
      '/objects/:kind/:id/history',
      async ({ params }): Promise<Answers['History']> => ({
        values: await store.history(userId, checkKind(params.kind), uuid(params.id, 'id')),
      }),
    );
    api.post('/edits', async ({ body }): Promise<Answers['State']> => {
      const { editId, edits } = checkEdits(body);
      await store.save(userId, editId, edits);
      return { seq: await store.lastSeq(userId) };
    });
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

/** Refuses changes sent by another website that is open in the same browser. Only browsers send these headers. */
function refuseOtherWebsites({ method, headers }: FastifyRequest) {
  if (method === 'GET' || method === 'HEAD') return;
  const site = headers['sec-fetch-site'];
  const same = site
    ? site === 'same-origin' || site === 'none'
    : !headers.origin || URL.parse(headers.origin)?.host === headers.host;
  if (!same) throw Object.assign(new BadRequest('Requests from other websites are not allowed'), { statusCode: 403 });
}
