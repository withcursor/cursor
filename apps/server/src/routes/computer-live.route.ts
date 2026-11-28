import { Hono, type Context } from 'hono';
import { ApiFailure } from '../api-platform/types.js';
import { ComputerLiveService, type Queryable, type TakeoverInput } from '../computer-live/index.js';
import { CdpWebSocketDriver } from '../computer-proxy/index.js';
import { defaultRunner } from './threads.route.js';

const userId = (c: Context) => c.get('userId') as string;
function failure(err: unknown): never {
  const msg = err instanceof Error ? err.message : 'computer live failed';
  throw new ApiFailure(msg.includes('not found') ? 'NotFound' : msg.includes('not open') ? 'Conflict' : 'ValidationFailed', msg);
}

/** Authenticated owner-only live-view endpoints. The same service methods are the seam for the WS binding; payloads are never persisted. */
export function createComputerLiveRoute(service?: ComputerLiveService) {
  const svc = () => service ?? new ComputerLiveService({ pool: defaultRunner().pool as Queryable, cdp: new CdpWebSocketDriver(process.env.FLOTILLA_COMPUTER_CDP_URL ?? 'ws://127.0.0.1:9222') });
  const app = new Hono();
  app.post('/threads/:threadId/computer/takeover', async (c) => c.json(await svc().start(userId(c), c.req.param('threadId'), c.req.query('runId') ?? null).catch(failure)));
  app.delete('/threads/:threadId/computer/takeover', async (c) => c.json(await svc().end(userId(c), c.req.param('threadId')).catch(failure)));
  app.get('/threads/:threadId/computer/frame', async (c) => c.json(await svc().frame(userId(c), c.req.param('threadId')).catch(failure)));
  app.post('/threads/:threadId/computer/input', async (c) => c.json(await svc().input(userId(c), c.req.param('threadId'), await c.req.json() as TakeoverInput).catch(failure)));
  return { basePath: '/api/v1', app, public: false };
}
export default createComputerLiveRoute();
