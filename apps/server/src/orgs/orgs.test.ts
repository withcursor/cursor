import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { ApiFailure, apiError } from '../api-platform/types.js';
import { createOrgsRoute } from '../routes/orgs.route.js';
import { OrgStore } from './index.js';

const exec = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let container = ''; let pool: pg.Pool; let app: Hono; let store: OrgStore; const txt: Record<string,string[][]> = {};
const users = {
  owner: ['usr_owner', 'owner@example.com', true], second: ['usr_second', 'second@example.com', true], admin: ['usr_admin', 'admin@example.com', true],
  member: ['usr_member', 'member@example.com', true], unverified: ['usr_unverified', 'unverified@example.com', false], outsider: ['usr_outsider', 'outsider@other.test', true]
} as const;
async function call(method: string, path: string, body?: unknown, user: string = users.owner[0]) {
  const r = await app.request(`/api/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-user': user }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: r.status === 204 ? null : await r.json() as any };
}
async function createOrg(name = 'Core') { return (await call('POST', '/orgs', { name })).json; }
async function addMember(org: string, user: string, role = 'member') { await pool.query('INSERT INTO org_members (org_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (org_id,user_id) DO UPDATE SET role=$3', [org, user, role]); }

beforeAll(async () => {
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop(); const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await sleep(250); } }
  await migrate(url); pool = new pg.Pool({ connectionString: url }); store = new OrgStore(url, async (name) => txt[name] ?? []);
  for (const [id, email, verified] of Object.values(users)) await pool.query('INSERT INTO users (id,email,role,email_verified) VALUES ($1,$2,$3,$4)', [id, email, 'member', verified]);
  app = new Hono(); app.use('*', async (c, next) => { c.set('userId' as never, c.req.header('x-user') as never); await next(); });
  app.onError((err, c) => (err instanceof ApiFailure ? apiError(c, err.kind, err.message) : apiError(c, 'Internal', String(err)))); app.route('/api/v1', createOrgsRoute(() => store).app);
}, 30_000);
afterAll(async () => { await store.pool.end().catch(() => undefined); await pool.end(); if (container) await exec('docker', ['rm', '-f', container]).catch(() => undefined); });

describe('organization core', () => {
  it('CAPY-357: owner/admin/member roles allow multiple owners but protect the last owner', async () => {
    const org = (await createOrg('Roles')).id;
    await addMember(org, users.second[0]); await addMember(org, users.member[0]);
    expect((await call('PATCH', `/orgs/${org}/members/${users.second[0]}`, { role: 'owner' })).json.role).toBe('owner');
    expect((await call('PATCH', `/orgs/${org}/members/${users.member[0]}`, { role: 'admin' }, users.second[0])).json.role).toBe('admin');
    expect((await call('PATCH', `/orgs/${org}/members/${users.member[0]}`, { role: 'member' }, users.second[0])).json.role).toBe('member');
    expect((await call('PATCH', `/orgs/${org}/members/${users.second[0]}`, { role: 'member' })).status).toBe(200);
    expect((await call('PATCH', `/orgs/${org}/members/${users.owner[0]}`, { role: 'member' })).status).toBe(409);
    expect((await call('DELETE', `/orgs/${org}/members/${users.owner[0]}`, undefined, users.second[0])).status).toBe(403);
  });

  it('CAPY-358: admins invite by email with hashed single-use tokens and revoked pending invites fail', async () => {
    const org = (await createOrg('Invites')).id; await addMember(org, users.admin[0], 'admin');
    const invite = await call('POST', `/orgs/${org}/invites`, { email: users.member[1], role: 'member' }, users.admin[0]);
    expect(invite.status).toBe(201); expect(invite.json.token).toMatch(/^oi_/);
    const stored = (await pool.query('SELECT token_hash,accepted_at,revoked_at FROM org_invites WHERE id=$1', [invite.json.id])).rows[0];
    expect(stored.token_hash).toMatch(/^[0-9a-f]{64}$/); expect(stored.token_hash).not.toBe(invite.json.token);
    expect((await call('POST', '/invites/accept', { token: invite.json.token }, users.member[0])).json).toMatchObject({ orgId: org, role: 'member' });
    expect((await pool.query('SELECT accepted_at IS NOT NULL done FROM org_invites WHERE id=$1', [invite.json.id])).rows[0].done).toBe(true);
    expect((await call('POST', '/invites/accept', { token: invite.json.token }, users.member[0])).status).toBe(404);
    expect((await call('POST', `/orgs/${org}/invites`, { email: users.second[1], role: 'owner' }, users.admin[0])).status).toBe(403);
    const duplicate = await call('POST', `/orgs/${org}/invites`, { email: users.member[1], role: 'member' }, users.admin[0]);
    expect((await call('POST', '/invites/accept', { token: duplicate.json.token }, users.member[0])).status).toBe(200);
    const revoked = await call('POST', `/orgs/${org}/invites`, { email: users.second[1], role: 'member' }, users.admin[0]);
    expect((await call('POST', `/orgs/${org}/invites/${revoked.json.id}/revoke`, undefined, users.admin[0])).status).toBe(204);
    expect((await call('POST', '/invites/accept', { token: revoked.json.token }, users.second[0])).status).toBe(404);
  });

  it('CAPY-359: verified email-domain users join without invites and unverified emails cannot', async () => {
    const org = (await createOrg('Domain')).id;
    const added = await call('POST', `/orgs/${org}/domains`, { domain: 'example.com' });
    expect(added.json.verified).toBe(false);
    expect((await call('POST', `/orgs/${org}/domains/verify`, { domain: 'example.com' })).status).toBe(403);
    txt['_flotilla.example.com'] = [[`flotilla-verification=${added.json.verificationToken}`]];
    expect((await call('POST', `/orgs/${org}/domains/verify`, { domain: 'example.com' })).json.verified).toBe(true);
    const duplicate = await call('POST', `/orgs/${org}/domains`, { domain: 'example.com' });
    expect(duplicate.json).toMatchObject({ verified: true, verificationToken: null });
    expect((await call('GET', '/orgs/joinable', undefined, users.second[0])).json.items.map((x: any) => x.id)).toContain(org);
    expect((await call('POST', `/orgs/${org}/join-domain`, undefined, users.second[0])).status).toBe(201);
    expect((await call('POST', `/orgs/${org}/join-domain`, undefined, users.unverified[0])).status).toBe(403);
    expect((await call('POST', `/orgs/${org}/join-domain`, undefined, users.outsider[0])).status).toBe(403);
  });

  it('CAPY-360: admins promote, demote and remove members; members cannot self-remove or change roles', async () => {
    const org = (await createOrg('Membership')).id; await addMember(org, users.admin[0], 'admin'); await addMember(org, users.member[0]);
    expect((await call('PATCH', `/orgs/${org}/members/${users.member[0]}`, { role: 'admin' }, users.admin[0])).status).toBe(200);
    expect((await call('PATCH', `/orgs/${org}/members/${users.member[0]}`, { role: 'member' }, users.admin[0])).status).toBe(200);
    expect((await call('PATCH', `/orgs/${org}/members/${users.admin[0]}`, { role: 'owner' }, users.member[0])).status).toBe(403);
    expect((await call('DELETE', `/orgs/${org}/members/${users.member[0]}`, undefined, users.member[0])).status).toBe(403);
    expect((await call('DELETE', `/orgs/${org}/members/${users.member[0]}`, undefined, users.admin[0])).status).toBe(204);
  });

  it('CAPY-364: a user creates a second org, switches it active and active data only includes that org', async () => {
    const first = (await createOrg('First org')).id; const second = (await createOrg('Second org')).id;
    await addMember(first, users.member[0]); await addMember(second, users.admin[0]);
    expect((await call('POST', `/orgs/${second}/switch`)).json.activeOrgId).toBe(second);
    const list = (await call('GET', '/orgs')).json;
    expect(list.items.map((x: any) => [x.name, x.active])).toEqual(expect.arrayContaining([['First org', false], ['Second org', true]]));
    const active = (await call('GET', '/orgs/active')).json;
    expect(active.id).toBe(second); expect(active.members.map((x: any) => x.userId).sort()).toEqual([users.admin[0], users.owner[0]].sort());
    expect(active.members.map((x: any) => x.userId)).not.toContain(users.member[0]);
  });
});
