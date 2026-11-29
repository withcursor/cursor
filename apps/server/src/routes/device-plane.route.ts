import { Hono } from 'hono';
import { devicesPairingStore } from '../devices-pairing/index.js';
import { ApiFailure } from '../api-platform/types.js';

export type DeviceHeartbeatStore = { heartbeat(token: string, status: 'online' | 'asleep' | 'offline'): Promise<unknown> };
/** Runner-facing heartbeats use 401 for a missing/revoked bearer token so the runner clears it and pairs again. */
export async function heartbeatForRunner(store: DeviceHeartbeatStore, token: string, status: 'online' | 'asleep' | 'offline'): Promise<unknown> {
  if (!token) throw new ApiFailure('Unauthorized', 'invalid device token');
  try { return await store.heartbeat(token, status); }
  catch (err) {
    if (err instanceof ApiFailure && err.kind === 'Forbidden' && err.message === 'invalid device token') throw new ApiFailure('Unauthorized', 'invalid device token');
    throw err;
  }
}

/** Public runner-device plane endpoints. Device tokens are bearer capabilities; only hashes are stored server-side. */
export function createDevicePlaneRoute(store = devicesPairingStore()) {
  const app = new Hono();
  app.post('/device-plane/heartbeat', async (c) => {
    const b = await c.req.json().catch(() => ({})) as { status?: 'online' | 'asleep' | 'offline' };
    const token = c.req.header('authorization')?.replace(/^Bearer /, '') ?? '';
    return c.json(await heartbeatForRunner(store, token, b.status ?? 'online'));
  });
  return { basePath: '/api/v1', app, public: true };
}
export default createDevicePlaneRoute();
