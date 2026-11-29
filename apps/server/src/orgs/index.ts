import { createHash, randomBytes } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';
import { migrate } from '../db/migrate.js';

type Row = Record<string, any>;
export type OrgRole = 'owner' | 'admin' | 'member';
export type OrgMember = { userId: string; email: string; role: OrgRole; joinedAt: string };
export type OrgInvite = { id: string; orgId: string; email: string; role: OrgRole; createdAt: string; expiresAt: string; revokedAt: string | null; acceptedAt: string | null };
export type OrgSummary = { id: string; name: string; role: OrgRole; active: boolean };
export type OrgDetail = { id: string; name: string; role: OrgRole; members: OrgMember[]; invites: OrgInvite[]; domains: { domain: string; verified: boolean }[] };
type TxtLookup = (name: string) => Promise<string[][]>;
const ROLES: OrgRole[] = ['owner', 'admin', 'member'];
const id = (prefix: string) => `${prefix}_${randomBytes(10).toString('hex')}`;
const emailOf = (raw: unknown) => {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) throw new ApiFailure('ValidationFailed', 'a valid email is required');
  return email;
};
const roleOf = (raw: unknown, fallback: OrgRole = 'member'): OrgRole => {
  const role = String(raw ?? fallback) as OrgRole;
  if (!ROLES.includes(role)) throw new ApiFailure('ValidationFailed', 'role must be owner, admin or member');
  return role;
};
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Multi-organization membership, role, invite, verified-domain and active-org core. */
export class OrgStore {
  readonly pool: pg.Pool;
  private ready?: Promise<unknown>;
  constructor(private readonly databaseUrl: string, private readonly lookupTxt: TxtLookup = resolveTxt) { this.pool = new pg.Pool({ connectionString: databaseUrl, max: 3 }); }
  private async q(sql: string, params: unknown[] = []): Promise<Row[]> {
    this.ready ??= migrate(this.databaseUrl).catch((err) => { this.ready = undefined; throw err; });
    await this.ready;
    return (await this.pool.query(sql, params)).rows;
  }
  private async member(orgId: string, userId: string): Promise<Row | undefined> {
    return (await this.q('SELECT * FROM org_members WHERE org_id=$1 AND user_id=$2', [orgId, userId]))[0];
  }
  private async requireRole(orgId: string, userId: string, roles: OrgRole[]): Promise<OrgRole> {
    const row = await this.member(orgId, userId);
    if (!row) throw new ApiFailure('NotFound', 'organization not found');
    if (!roles.includes(row.role)) throw new ApiFailure('Forbidden', 'organization admin required');
    return row.role;
  }
  private async lockOrg(tx: pg.PoolClient, orgId: string): Promise<void> { await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`org:${orgId}`]); }
  async create(userId: string, input: { name?: unknown }): Promise<OrgSummary> {
    const name = String(input.name ?? '').trim();
    if (!name || name.length > 120) throw new ApiFailure('ValidationFailed', 'name must be 1-120 characters');
    const orgId = id('org');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO orgs (id,name,created_by) VALUES ($1,$2,$3)', [orgId, name, userId]);
      await client.query(`INSERT INTO org_members (org_id,user_id,role) VALUES ($1,$2,'owner')`, [orgId, userId]);
      await client.query(`INSERT INTO user_org_states (user_id,active_org_id) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET active_org_id=COALESCE(user_org_states.active_org_id,$2)`, [userId, orgId]);
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
    const active = (await this.q('SELECT active_org_id FROM user_org_states WHERE user_id=$1', [userId]))[0]?.active_org_id;
    return { id: orgId, name, role: 'owner', active: active === orgId };
  }

  async list(userId: string): Promise<{ activeOrgId: string | null; items: OrgSummary[] }> {
    const rows = await this.q(`SELECT o.id,o.name,m.role,s.active_org_id FROM org_members m JOIN orgs o ON o.id=m.org_id AND o.deleted_at IS NULL LEFT JOIN user_org_states s ON s.user_id=m.user_id WHERE m.user_id=$1 ORDER BY o.created_at,o.name`, [userId]);
    const activeOrgId = rows[0]?.active_org_id ?? null;
    return { activeOrgId, items: rows.map((r) => ({ id: r.id, name: r.name, role: r.role, active: r.id === activeOrgId })) };
  }

  async switch(orgId: string, userId: string): Promise<{ activeOrgId: string }> {
    await this.requireRole(orgId, userId, ROLES);
    await this.q('INSERT INTO user_org_states (user_id,active_org_id,updated_at) VALUES ($1,$2,now()) ON CONFLICT (user_id) DO UPDATE SET active_org_id=$2,updated_at=now()', [userId, orgId]);
    return { activeOrgId: orgId };
  }

  async active(userId: string): Promise<OrgDetail | null> {
    const state = (await this.q('SELECT active_org_id FROM user_org_states WHERE user_id=$1', [userId]))[0];
    if (!state?.active_org_id) return null;
    const orgId = state.active_org_id;
    const membership = await this.member(orgId, userId);
    if (!membership) return null;
    const org = (await this.q('SELECT * FROM orgs WHERE id=$1 AND deleted_at IS NULL', [orgId]))[0];
    if (!org) return null;
    const members = await this.q('SELECT m.user_id,m.role,m.created_at,u.email FROM org_members m JOIN users u ON u.id=m.user_id WHERE m.org_id=$1 ORDER BY m.created_at,u.email', [orgId]);
    const invites = await this.q(`SELECT * FROM org_invites WHERE org_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL ORDER BY created_at`, [orgId]);
    const domains = await this.q('SELECT domain,verified FROM org_domains WHERE org_id=$1 ORDER BY domain', [orgId]);
    return { id: orgId, name: org.name, role: membership.role,
      members: members.map((r) => ({ userId: r.user_id, email: r.email, role: r.role, joinedAt: r.created_at.toISOString() })),
      invites: membership.role === 'owner' || membership.role === 'admin' ? invites.map((r) => this.inviteView(r)) : [],
      domains: domains.map((r) => ({ domain: r.domain, verified: r.verified })) };
  }

  private inviteView(r: Row): OrgInvite {
    return { id: r.id, orgId: r.org_id, email: r.email, role: r.role, createdAt: r.created_at.toISOString(), expiresAt: r.expires_at.toISOString(), revokedAt: r.revoked_at?.toISOString() ?? null, acceptedAt: r.accepted_at?.toISOString() ?? null };
  }

  async invite(orgId: string, userId: string, input: { email?: unknown; role?: unknown }): Promise<OrgInvite & { token: string }> {
    const actor = await this.requireRole(orgId, userId, ['owner', 'admin']);
    const email = emailOf(input.email); const role = roleOf(input.role);
    if (role === 'owner' && actor !== 'owner') throw new ApiFailure('Forbidden', 'only an owner can invite another owner');
    const token = `oi_${randomBytes(24).toString('base64url')}`; const inviteId = id('oin');
    const row = (await this.q(`INSERT INTO org_invites (id,org_id,email,role,token_hash,created_by,expires_at) VALUES ($1,$2,$3,$4,$5,$6,now()+interval '7 days') RETURNING *`, [inviteId, orgId, email, role, hashToken(token), userId]))[0];
    await this.q('INSERT INTO org_audit_log (org_id,actor_id,action,target_type,target_id) VALUES ($1,$2,$3,$4,$5)', [orgId, userId, 'member.invite', 'invite', inviteId]);
    return { ...this.inviteView(row), token };
  }

  async revokeInvite(orgId: string, inviteId: string, userId: string): Promise<void> {
    await this.requireRole(orgId, userId, ['owner', 'admin']);
    const updated = await this.q('UPDATE org_invites SET revoked_at=now() WHERE org_id=$1 AND id=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id', [orgId, inviteId]);
    if (!updated[0]) throw new ApiFailure('NotFound', 'pending invite not found');
  }

  async acceptInvite(token: string, userId: string): Promise<{ orgId: string; role: OrgRole }> {
    if (!token.startsWith('oi_')) throw new ApiFailure('ValidationFailed', 'invite token is invalid');
    const user = (await this.q('SELECT email FROM users WHERE id=$1', [userId]))[0];
    if (!user) throw new ApiFailure('NotFound', 'user not found');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const invite = (await client.query(`UPDATE org_invites SET accepted_at=now() WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() RETURNING *`, [hashToken(token)])).rows[0];
      if (!invite || invite.email !== user.email.toLowerCase()) throw new ApiFailure('NotFound', 'pending invite not found');
      await this.lockOrg(client, invite.org_id);
      await client.query('INSERT INTO org_members (org_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (org_id,user_id) DO NOTHING', [invite.org_id, userId, invite.role]);
      await client.query('INSERT INTO user_org_states (user_id,active_org_id) VALUES ($1,$2) ON CONFLICT (user_id) DO NOTHING', [userId, invite.org_id]);
      await client.query('COMMIT');
      return { orgId: invite.org_id, role: invite.role };
    } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
  }

  async addDomain(orgId: string, userId: string, raw: unknown): Promise<{ domain: string; verified: boolean; verificationToken: string | null }> {
    await this.requireRole(orgId, userId, ['owner', 'admin']);
    const domain = String(raw ?? '').trim().toLowerCase();
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(domain) || domain.length > 253) throw new ApiFailure('ValidationFailed', 'domain must be a DNS name');
    const existing = (await this.q('SELECT verified FROM org_domains WHERE org_id=$1 AND domain=$2', [orgId, domain]))[0];
    if (existing) return { domain, verified: existing.verified, verificationToken: null };
    const token = `odv_${randomBytes(20).toString('base64url')}`;
    await this.q('INSERT INTO org_domains (org_id,domain,verification_token_hash) VALUES ($1,$2,$3)', [orgId, domain, hashToken(token)]);
    return { domain, verified: false, verificationToken: token };
  }

  async verifyDomain(orgId: string, userId: string, raw: unknown): Promise<{ domain: string; verified: true }> {
    await this.requireRole(orgId, userId, ['owner', 'admin']);
    const domain = String(raw ?? '').trim().toLowerCase();
    const existing = (await this.q('SELECT verification_token_hash FROM org_domains WHERE org_id=$1 AND domain=$2', [orgId, domain]))[0];
    if (!existing) throw new ApiFailure('NotFound', 'domain not found');
    const records = await this.lookupTxt(`_flotilla.${domain}`).catch(() => [] as string[][]);
    const ok = records.flat().some((part) => part.startsWith('flotilla-verification=') && hashToken(part.slice('flotilla-verification='.length)) === existing.verification_token_hash);
    if (!ok) throw new ApiFailure('Forbidden', 'publish the flotilla-verification TXT record before verifying this domain');
    await this.q('UPDATE org_domains SET verified=true,verified_at=now() WHERE org_id=$1 AND domain=$2', [orgId, domain]);
    return { domain, verified: true };
  }

  async joinable(userId: string): Promise<{ items: { id: string; name: string; domain: string }[] }> {
    const user = (await this.q('SELECT email,email_verified FROM users WHERE id=$1', [userId]))[0];
    if (!user?.email_verified) return { items: [] };
    const domain = user.email.toLowerCase().split('@').pop();
    const rows = await this.q(`SELECT o.id,o.name,d.domain FROM org_domains d JOIN orgs o ON o.id=d.org_id WHERE d.domain=$1 AND d.verified=true AND NOT EXISTS (SELECT 1 FROM org_members m WHERE m.org_id=o.id AND m.user_id=$2) ORDER BY o.name`, [domain, userId]);
    return { items: rows.map((r) => ({ id: r.id, name: r.name, domain: r.domain })) };
  }

  async joinByDomain(orgId: string, userId: string): Promise<{ orgId: string; role: 'member' }> {
    const user = (await this.q('SELECT email,email_verified FROM users WHERE id=$1', [userId]))[0];
    if (!user) throw new ApiFailure('NotFound', 'user not found');
    if (!user.email_verified) throw new ApiFailure('Forbidden', 'verify your email before joining by domain');
    const domain = user.email.toLowerCase().split('@').pop();
    const match = (await this.q('SELECT 1 FROM org_domains WHERE org_id=$1 AND domain=$2 AND verified=true', [orgId, domain]))[0];
    if (!match) throw new ApiFailure('Forbidden', 'your verified email domain is not allowed for this organization');
    await this.q(`INSERT INTO org_members (org_id,user_id,role) VALUES ($1,$2,'member') ON CONFLICT (org_id,user_id) DO NOTHING`, [orgId, userId]);
    await this.q('INSERT INTO user_org_states (user_id,active_org_id) VALUES ($1,$2) ON CONFLICT (user_id) DO NOTHING', [userId, orgId]);
    return { orgId, role: 'member' };
  }

  async setRole(orgId: string, actorId: string, targetId: string, rawRole: unknown): Promise<{ userId: string; role: OrgRole }> {
    const actor = await this.requireRole(orgId, actorId, ['owner', 'admin']);
    const role = roleOf(rawRole);
    const target = await this.member(orgId, targetId);
    if (!target) throw new ApiFailure('NotFound', 'member not found');
    if (actor !== 'owner' && (target.role === 'owner' || role === 'owner')) throw new ApiFailure('Forbidden', 'only an owner can change owner roles');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN'); await this.lockOrg(client, orgId);
      const actorNow = (await client.query('SELECT role FROM org_members WHERE org_id=$1 AND user_id=$2', [orgId, actorId])).rows[0]?.role;
      const targetNow = (await client.query('SELECT role FROM org_members WHERE org_id=$1 AND user_id=$2', [orgId, targetId])).rows[0];
      if (!actorNow || !['owner','admin'].includes(actorNow)) throw new ApiFailure('Forbidden', 'organization admin required');
      if (!targetNow) throw new ApiFailure('NotFound', 'member not found');
      if (actorNow !== 'owner' && (targetNow.role === 'owner' || role === 'owner')) throw new ApiFailure('Forbidden', 'only an owner can change owner roles');
      if (targetNow.role === 'owner' && role !== 'owner' && (await client.query(`SELECT count(*)::int n FROM org_members WHERE org_id=$1 AND role='owner'`, [orgId])).rows[0].n <= 1) throw new ApiFailure('Conflict', 'the last owner cannot be demoted');
      const row = (await client.query('UPDATE org_members SET role=$3 WHERE org_id=$1 AND user_id=$2 RETURNING user_id,role', [orgId, targetId, role])).rows[0];
      await client.query('INSERT INTO org_audit_log (org_id,actor_id,action,target_type,target_id) VALUES ($1,$2,$3,$4,$5)', [orgId, actorId, 'member.role', 'user', targetId]);
      await client.query('COMMIT');
      return { userId: row.user_id, role: row.role };
    } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
  }

  async remove(orgId: string, actorId: string, targetId: string): Promise<void> {
    const actor = await this.requireRole(orgId, actorId, ['owner', 'admin']);
    const target = await this.member(orgId, targetId);
    if (!target) throw new ApiFailure('NotFound', 'member not found');
    if (actorId === targetId) throw new ApiFailure('Conflict', 'members cannot remove themselves; ask an organization admin');
    if (actor !== 'owner' && target.role === 'owner') throw new ApiFailure('Forbidden', 'only an owner can remove an owner');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN'); await this.lockOrg(client, orgId);
      const targetNow = (await client.query('SELECT role FROM org_members WHERE org_id=$1 AND user_id=$2', [orgId, targetId])).rows[0];
      if (!targetNow) throw new ApiFailure('NotFound', 'member not found');
      if (targetNow.role === 'owner' && (await client.query(`SELECT count(*)::int n FROM org_members WHERE org_id=$1 AND role='owner'`, [orgId])).rows[0].n <= 1) throw new ApiFailure('Conflict', 'the last owner cannot be removed');
      await client.query('INSERT INTO org_departed_members (org_id,user_id,role,departed_by) VALUES ($1,$2,$3,$4) ON CONFLICT (org_id,user_id) DO UPDATE SET departed_at=now(),departed_by=$4', [orgId, targetId, targetNow.role, actorId]);
      await client.query('UPDATE org_resources SET departed=true WHERE org_id=$1 AND owner_id=$2', [orgId, targetId]);
      await client.query("DELETE FROM thread_members tm USING org_resources r WHERE tm.thread_id=r.resource_id AND r.org_id=$1 AND r.type IN ('thread','captain') AND tm.user_id=$2", [orgId, targetId]);
      const gone = (await client.query('DELETE FROM org_members WHERE org_id=$1 AND user_id=$2 RETURNING user_id', [orgId, targetId])).rows[0];
      if (!gone) throw new ApiFailure('NotFound', 'member not found');
      await client.query('INSERT INTO org_audit_log (org_id,actor_id,action,target_type,target_id) VALUES ($1,$2,$3,$4,$5)', [orgId, actorId, 'member.remove', 'user', targetId]);
      await client.query('DELETE FROM user_org_states WHERE user_id=$1 AND active_org_id=$2', [targetId, orgId]);
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
  }
}

const stores = new Map<string, OrgStore>();
export function orgStore(databaseUrl = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla'): OrgStore {
  let s = stores.get(databaseUrl);
  if (!s) stores.set(databaseUrl, s = new OrgStore(databaseUrl));
  return s;
}
