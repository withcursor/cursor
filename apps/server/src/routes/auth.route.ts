import { Hono } from 'hono';
import { z } from 'zod';
import { authStore, cookieSession, sessionCookie } from '../auth/store.js';
import { issueAutomaticLocalSession } from '../auth/localAuto.js';
import { authMode, constantTimeEqual, loopbackHost, type AuthMode } from '../auth/local.js';
import { TwoStepService } from '../two-step/index.js';

export { sessionCookie } from '../auth/store.js';
const credentials = z.object({ email: z.string().min(1), password: z.string().min(1) });
const setupCredentials = credentials.extend({ token: z.string().min(1) });

export function createAuthRoute(store = authStore(), mode: AuthMode = authMode()) {
  const app = new Hono();
  const csrf = (c: { req: { header(n: string): string | undefined } }) => store.session(cookieSession(c.req.header('cookie')));
  const localPrincipal = async (c: { req: { header(n: string): string | undefined } }, token: string | undefined) => {
    if (mode.kind !== 'local') return { status: 404 as const };
    if (!loopbackHost(c.req.header('host')) || !token || !constantTimeEqual(token, mode.token)) return { status: 403 as const };
    return { status: 200 as const, userId: (await store.ensureOwner()).userId };
  };
  const localCookie = (c: { req: { header(n: string): string | undefined; url: string } }, id: string) => sessionCookie(id, c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https://'));
  app.get('/local/enter', async (c) => {
    const out = await localPrincipal(c, c.req.query('token'));
    if (out.status !== 200) return c.body(null, out.status);
    const session = await store.localSession(out.userId);
    c.header('set-cookie', localCookie(c, session.id));
    const to = c.req.query('to') ?? '/';
    return c.redirect(to.startsWith('/') && !to.startsWith('//') ? to : '/', 302);
  });
  app.post('/local/session', async (c) => {
    const out = await localPrincipal(c, c.req.header('x-flotilla-local-token'));
    if (out.status !== 200) return c.body(null, out.status);
    const session = await store.localSession(out.userId);
    c.header('set-cookie', localCookie(c, session.id));
    return c.json({ userId: out.userId, csrfToken: session.csrfToken });
  });
  app.get('/mode', (c) => c.json({ mode: mode.kind }));
  app.post('/setup', async (c) => {
    if (await store.userCount() > 0) return c.json({ error: 'setup complete' }, 409);
    const body = setupCredentials.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'email, password and token required' }, 400);
    const out = await store.setup(body.data.email, body.data.password, body.data.token);
    if (!out) return c.json({ error: 'invalid setup token' }, 403);
    return c.json(out, 201);
  });
  app.post('/login', async (c) => {
    const body = credentials.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'email and password required' }, 400);
    const site=c.req.header('sec-fetch-site');const origin=c.req.header('origin');const rawHost=(c.req.header('x-forwarded-host')??c.req.header('host')??'').split(',')[0].trim();const host=rawHost.startsWith('[')?rawHost.slice(1,rawHost.indexOf(']')):rawHost.split(':')[0];if(site==='cross-site'||(origin&&new URL(origin).hostname!==host))return c.text('forbidden',403);
    let out;try{out=await new TwoStepService(store.pool,store).beginPasswordLogin(body.data.email, body.data.password)}catch(e){const msg=e instanceof Error?e.message:String(e);return c.json({error:msg},msg==='invalid credentials'?401:403)}
    const secure = c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https://');
    if(!out.complete){c.header('set-cookie',`flotilla_two_step=${out.challengeId}.${out.browserSecret}; Path=/api/v1/two-step/challenges; HttpOnly; SameSite=Strict; Max-Age=300${secure?'; Secure':''}`);return c.json({twoStepRequired:true,challengeId:out.challengeId,challenge:out.challenge,methods:out.methods})}
    const session=out.session;
    c.header('set-cookie', sessionCookie(session.id, secure));
    const user=(await store.pool.query('SELECT role FROM users WHERE id=$1',[session.userId])).rows[0];return c.json({ userId: session.userId, role:user?.role, csrfToken: session.csrfToken });
  });
  app.post('/logout', async (c) => {
    const session = await csrf(c);
    if (!session) return c.text('unauthorized', 401);
    if (c.req.header('x-flotilla-csrf') !== session.csrfToken) return c.text('forbidden', 403);
    await store.logout(session.id);
    c.header('set-cookie', 'flotilla_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return c.json({ ok: true });
  });
  app.get('/me', async (c) => {
    const session = (await csrf(c)) ?? (await issueAutomaticLocalSession(c, store, mode));
    if (!session) return c.text('unauthorized', 401);
    const user=(await store.pool.query('SELECT u.role,s.sign_in_method FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=$1',[session.id])).rows[0];return c.json({ userId: session.userId, role:user?.role, signInMethod:user?.sign_in_method, csrfToken: session.csrfToken });
  });
  return { basePath: '/api/v1/auth', app, public: true };
}
export default createAuthRoute();
