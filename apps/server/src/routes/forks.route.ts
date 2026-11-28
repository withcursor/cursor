import { Hono, type Context } from 'hono';
import { forkStore, type ForkStore } from '../forks/index.js';

const userId = (c: Context) => c.get('userId') as string;
const body = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

/** Fork/side-chat creation and listing. The returned `openAs` is the thread-tab hint used by the web UI. */
export function createForksRoute(store = () => forkStore() as ForkStore) {
  const app = new Hono();
  app.post('/threads/:id/forks', async (c) => c.json(await store().create(c.req.param('id'), userId(c), await body(c) as never), 201));
  app.get('/threads/:id/forks', async (c) => c.json({ items: await store().list(c.req.param('id'), userId(c)) }));
  app.get('/forks/:id', async (c) => c.json(await store().get(c.req.param('id'), userId(c))));
  return { basePath: '/api/v1', app, public: false };
}
export default createForksRoute();
