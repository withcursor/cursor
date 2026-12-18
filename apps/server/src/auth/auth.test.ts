import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { AuthStore, authStore } from './store.js';
import { createAuthRoute } from '../routes/auth.route.js';
import { assertLocalModeSafe, authMode } from './local.js';
import { requireSession } from './requireSession.js';

const exec = promisify(execFile);
let container = ''; let url = ''; let store: AuthStore; let app: Hono;
beforeAll(async () => {
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop();
  url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) {
    try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  await migrate(url);
  process.env.DATABASE_URL = url;
  store = new AuthStore(url);
  app = new Hono();
  app.route('/api/v1/auth', createAuthRoute(store, { kind: 'setup-token' }).app);
  app.get('/secure', requireSession, (c) => c.text('ok'));
  app.post('/secure', requireSession, (c) => c.text('posted'));
}, 30_000);
afterAll(async () => { await store.pool.end(); await authStore(url).pool.end().catch(() => undefined); if (container) await exec('docker', ['rm', '-f', container]).catch(() => undefined); });

describe('auth', () => {
  it('rejects malformed credentials before setup or login', async () => {
    for (const path of ['setup', 'login']) {
      for (const body of [null, { email: 'a@x', password: 42, token: 'bad' }]) {
        const response = await app.request(`http://local/api/v1/auth/${path}`, { method: 'POST', body: JSON.stringify(body) });
        expect.soft(response.status, path).toBe(400);
      }
    }
  });
  it('sets up once with token, logs in with secure host-only cookie, and rejects wrong password', async () => {
    const token = await store.getSetupToken();
    expect((await app.request('http://local/api/v1/auth/setup', { method: 'POST', body: JSON.stringify({ email: 'a@x', password: 'pw', token: 'bad' }) })).status).toBe(403);
    const created = await app.request('http://local/api/v1/auth/setup', { method: 'POST', body: JSON.stringify({ email: 'a@x', password: 'pw', token }) });
    expect(created.status).toBe(201);
    expect((await app.request('http://local/api/v1/auth/setup', { method: 'POST', body: JSON.stringify({ email: 'b@x', password: 'pw', token }) })).status).toBe(409);
    expect((await app.request('http://local/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@x', password: 'wrong' }) })).status).toBe(401);
    const login = await app.request('https://local/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@x', password: 'pw' }) });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('HttpOnly'); expect(cookie).toContain('SameSite=Lax'); expect(cookie).toContain('Secure'); expect(cookie).not.toContain('Domain=');
  });
  it('requires cookie and CSRF for non-GET', async () => {
    const login = await app.request('http://local/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@x', password: 'pw' }) });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
    const { csrfToken } = await login.json() as { csrfToken: string };
    expect((await app.request('http://local/secure')).status).toBe(401);
    expect((await app.request('http://local/secure', { headers: { cookie } })).status).toBe(200);
    expect((await app.request('http://local/secure', { method: 'POST', headers: { cookie } })).status).toBe(403);
    expect((await app.request('http://local/secure', { method: 'POST', headers: { cookie, 'x-flotilla-csrf': csrfToken } })).status).toBe(200);
  });

  it('local enter signs in the owner and rejects bad token, host and external redirect', async () => {
    const token = '0123456789abcdef0123456789abcdef';
    const local = new Hono();
    local.route('/api/v1/auth', createAuthRoute(store, { kind: 'local', token }).app);
    const enter = await local.request(`http://localhost/api/v1/auth/local/enter?token=${token}&to=/`, { headers: { host: 'localhost' } });
    expect(enter.status).toBe(302);
    expect(enter.headers.get('location')).toBe('/');
    const cookie = (enter.headers.get('set-cookie') ?? '').split(';')[0];
    expect((await local.request('http://localhost/api/v1/auth/me', { headers: { cookie } })).status).toBe(200);
    expect((await local.request(`http://localhost/api/v1/auth/local/enter?token=wrong&to=/`)).status).toBe(403);
    expect((await local.request(`http://localhost/api/v1/auth/local/enter?token=${token}&to=/`, { headers: { host: 'evil.example' } })).status).toBe(403);
    const external = await local.request(`http://localhost/api/v1/auth/local/enter?token=${token}&to=//evil.example`, { headers: { host: 'localhost' } });
    expect(external.headers.get('location')).toBe('/');
  });
  it('local native session returns csrf and concurrent enters create one owner', async () => {
    const root = new pg.Client({ connectionString: url });
    await root.connect();
    await root.query('DROP DATABASE IF EXISTS flotilla_local_test WITH (FORCE)');
    await root.query('CREATE DATABASE flotilla_local_test');
    await root.end();
    const dburl = url.replace(/\/postgres$/, '/flotilla_local_test');
    await migrate(dburl);
    const fresh = new AuthStore(dburl);
    const token = 'fedcba9876543210fedcba9876543210';
    const local = new Hono();
    local.route('/api/v1/auth', createAuthRoute(fresh, { kind: 'local', token }).app);
    const pair = await Promise.all([
      local.request(`http://localhost/api/v1/auth/local/enter?token=${token}&to=/`, { headers: { host: 'localhost' } }),
      local.request(`http://localhost/api/v1/auth/local/enter?token=${token}&to=/`, { headers: { host: 'localhost' } }),
    ]);
    expect(pair.map((x) => x.status)).toEqual([302, 302]);
    expect((await fresh.pool.query('SELECT count(*)::int n FROM users')).rows[0].n).toBe(1);
    const native = await local.request('http://localhost/api/v1/auth/local/session', { method: 'POST', headers: { host: 'localhost', 'x-flotilla-local-token': token } });
    expect(native.status).toBe(200);
    expect(native.headers.get('set-cookie')).toContain('flotilla_session=');
    expect(((await native.json()) as { csrfToken?: string }).csrfToken).toBeTruthy();
    await fresh.pool.end();
  });
  it('auto-signs loopback requests in local mode but not non-loopback or public mode', async () => {
    const token = 'aabbccddeeff00112233445566778899';
    const oldToken = process.env.FLOTILLA_LOCAL_TOKEN;
    const oldLocal = process.env.FLOTILLA_LOCAL;
    process.env.FLOTILLA_LOCAL_TOKEN = token;
    delete process.env.FLOTILLA_LOCAL;
    try {
      const local = new Hono();
      local.route('/api/v1/auth', createAuthRoute(store, { kind: 'local', token }).app);
      local.get('/secure', requireSession, (c) => c.text('ok'));
      const secure = await local.request('http://localhost/secure', { headers: { host: 'localhost' } });
      expect(secure.status).toBe(200);
      const cookie = (secure.headers.get('set-cookie') ?? '').split(';')[0];
      expect(cookie).toContain('flotilla_session=');
      const me = await local.request('http://localhost/api/v1/auth/me', { headers: { host: 'localhost', cookie } });
      expect(me.status).toBe(200);
      expect(((await me.json()) as { signInMethod?: string }).signInMethod).toBe('local');
      const again = await local.request('http://localhost/secure', { headers: { host: 'localhost' } });
      expect(((again.headers.get('set-cookie') ?? '').split(';')[0])).toBe(cookie);
      const external = await local.request('http://localhost/secure', { headers: { host: 'evil.example' } });
      expect(external.status).toBe(401);
      expect(external.headers.get('set-cookie')).toBeNull();
      process.env.FLOTILLA_LOCAL = '0';
      const publicMode = await local.request('http://localhost/secure', { headers: { host: 'localhost' } });
      expect(publicMode.status).toBe(401);
      expect(publicMode.headers.get('set-cookie')).toBeNull();
    } finally {
      if (oldToken === undefined) delete process.env.FLOTILLA_LOCAL_TOKEN; else process.env.FLOTILLA_LOCAL_TOKEN = oldToken;
      if (oldLocal === undefined) delete process.env.FLOTILLA_LOCAL; else process.env.FLOTILLA_LOCAL = oldLocal;
    }
  });

  it('local routes are absent without a token and public local mode is refused', async () => {
    expect((await app.request('http://localhost/api/v1/auth/local/enter?token=x&to=/')).status).toBe(404);
    expect((await app.request('http://localhost/api/v1/auth/local/session', { method: 'POST' })).status).toBe(404);
    expect(((await (await app.request('http://localhost/api/v1/auth/mode')).json()) as { mode: string }).mode).toBe('setup-token');
    expect(authMode({ FLOTILLA_LOCAL_TOKEN: 'x'.repeat(32) }).kind).toBe('local');
    expect(authMode({ FLOTILLA_LOCAL_TOKEN: 'x'.repeat(32), FLOTILLA_LOCAL: '0' }).kind).toBe('setup-token');
    expect(() => assertLocalModeSafe({ kind: 'local', token: 'x'.repeat(32) }, { FLOTILLA_PUBLIC_URL: 'https://flotilla.example.com' })).toThrow('local mode refuses public address');
    expect(() => assertLocalModeSafe({ kind: 'local', token: 'x'.repeat(32) }, { FLOTILLA_PUBLIC_URL: 'http://192.168.1.8:8080' })).not.toThrow();
    expect(() => assertLocalModeSafe({ kind: 'local', token: 'x'.repeat(32) }, { FLOTILLA_BIND: '0.0.0.0' })).toThrow('local mode refuses public bind');
    expect(() => assertLocalModeSafe({ kind: 'local', token: 'x'.repeat(32) }, { FLOTILLA_BIND: '127.0.0.1' })).not.toThrow();
  });
});
