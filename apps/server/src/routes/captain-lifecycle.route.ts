import { Hono } from 'hono';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';
import { CaptainLifecycleStore, type LifecycleDeps } from '../captain-lifecycle/index.js';
import { machineCore } from '../machines/machine-core.js';
import { defaultRunner } from './threads.route.js';

function userId(c: unknown): string { return (c as { get(key: string): string }).get('userId'); }
async function jsonBody(c: { req: { json(): Promise<any> } }, required = true): Promise<Record<string, any>> {
  const b = await c.req.json().catch(() => null);
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    if (required) throw new ApiFailure('ValidationFailed', 'a JSON object body is required');
    return {};
  }
  return b as Record<string, any>;
}

export function createCaptainLifecycleRoute(pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla' }), deps?: Partial<LifecycleDeps>) {
  const lifecycleDeps: LifecycleDeps = { runner: defaultRunner() as never, machines: machineCore(), ...deps } as LifecycleDeps;
  const store = new CaptainLifecycleStore(pool, lifecycleDeps);
  const app = new Hono();
  app.post('/folders', async (c) => c.json(await store.createFolder(userId(c), await jsonBody(c)), 201));
  app.post('/folders/:id/threads', async (c) => c.json(await store.addFolderThread(userId(c), c.req.param('id'), String((await jsonBody(c)).threadId ?? ''))));
  app.post('/folders/:id/promote', async (c) => c.json(await store.promoteFolder(userId(c), c.req.param('id'), await jsonBody(c, false)), 201));
  app.post('/captains/:id/archive', async (c) => c.json(await store.archiveCaptain(userId(c), c.req.param('id'))));
  app.post('/captains/:id/unarchive', async (c) => c.json(await store.unarchiveCaptain(userId(c), c.req.param('id'))));
  app.post('/captains/:id/demote', async (c) => c.json(await store.demoteCaptain(userId(c), c.req.param('id'))));
  app.delete('/captains/:id', async (c) => c.json(await store.deleteCaptain(userId(c), c.req.param('id'), (await jsonBody(c, false)).confirm)));
  return { app, store };
}

export default { basePath: '/api/v1/captain-lifecycle', app: createCaptainLifecycleRoute().app };
