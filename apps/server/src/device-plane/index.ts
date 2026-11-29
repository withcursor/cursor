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
