import { Hono } from 'hono';
import { heartbeatForRunner } from '../device-plane/index.js';
import { devicesPairingStore } from '../devices-pairing/index.js';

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
