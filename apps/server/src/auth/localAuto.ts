import type { Context } from 'hono';
import { authMode, loopbackHost, type AuthMode } from './local.js';
import { authStore, sessionCookie, type AuthStore, type Session } from './store.js';

export async function issueAutomaticLocalSession(c: Context, store: AuthStore = authStore(), mode: AuthMode = authMode()): Promise<Session | null> {
  if (mode.kind !== 'local' || !loopbackHost(c.req.header('host'))) return null;
  const owner = await store.ensureOwner();
  const session = await store.localSession(owner.userId);
  const secure = c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https://');
  c.header('set-cookie', sessionCookie(session.id, secure));
  return session;
}
