import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';

export type OrgRole = 'owner' | 'admin' | 'member';
export type OrgSummary = { id: string; name: string; role: OrgRole; active: boolean };
export type OrgMember = { userId: string; email: string; role: OrgRole };
export type OrgDetail = { id: string; name: string; role: OrgRole; members: OrgMember[]; invites: { id: string; email: string; role: OrgRole }[]; domains: { domain: string; verified: boolean }[] };
export type JoinableOrg = { id: string; name: string; domain: string };

export function canManageMembers(role: OrgRole | undefined): boolean { return role === 'owner' || role === 'admin'; }
export function memberRoleChoices(actor: OrgRole | undefined): OrgRole[] { return actor === 'owner' ? ['owner', 'admin', 'member'] : actor === 'admin' ? ['admin', 'member'] : []; }
export function activeOnly(items: OrgSummary[]): OrgSummary[] { return items.filter((x) => x.active); }

export function JoinableOrgRows({ items, onJoin }: { items: JoinableOrg[]; onJoin(id: string): void }) {
  if (!items.length) return null;
  return <section className='card' aria-label='joinable organizations'><h2>Join with verified email domain</h2>{items.map((o) => <div className='row' key={o.id}><span>{o.name} · {o.domain}</span><button onClick={() => onJoin(o.id)}>Join</button></div>)}</section>;
}
export function OrgDirectory({ items, onSwitch }: { items: OrgSummary[]; onSwitch(id: string): void }) {
  return <div className='list'>{items.map((o) => <div className='row' key={o.id}><span>{o.name} · {o.role}{o.active ? ' · active' : ''}</span>{!o.active && <button onClick={() => onSwitch(o.id)}>Switch</button>}</div>)}</div>;
}
export function MemberRows({ org, onRole, onRemove }: { org: OrgDetail; onRole(userId: string, role: OrgRole): void; onRemove(userId: string): void }) {
  const manage = canManageMembers(org.role); const choices = memberRoleChoices(org.role);
  return <div className='list'>{org.members.map((m) => <div className='row' key={m.userId}><span>{m.email}</span>{manage ? <><select aria-label={`role for ${m.email}`} value={m.role} onChange={(e) => onRole(m.userId, e.target.value as OrgRole)}>{choices.map((r) => <option key={r} value={r}>{r}</option>)}</select><button onClick={() => onRemove(m.userId)}>Remove</button></> : <span>{m.role}</span>}</div>)}</div>;
}

function OrgsPage() {
  const [items, setItems] = useState<OrgSummary[]>([]); const [active, setActive] = useState<OrgDetail | null>(null); const [joinable, setJoinable] = useState<JoinableOrg[]>([]);
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [inviteRole, setInviteRole] = useState<OrgRole>('member'); const [inviteToken, setInviteToken] = useState(''); const [domain, setDomain] = useState(''); const [domainToken, setDomainToken] = useState('');
  const load = async () => { const list = await api('/orgs'); setItems(list.items); setActive(await api('/orgs/active')); setJoinable((await api('/orgs/joinable').catch(() => ({ items: [] }))).items); };
  useEffect(() => { void load().catch(() => undefined); }, []);
  const create = async () => { if (!name.trim()) return; await api('/orgs', { method: 'POST', body: JSON.stringify({ name }) }); setName(''); await load(); };
  const invite = async () => { if (!active || !email.trim()) return; const x = await api(`/orgs/${active.id}/invites`, { method: 'POST', body: JSON.stringify({ email, role: inviteRole }) }); setInviteToken(x.token); setEmail(''); await load(); };
  return <main><h1>Organizations</h1>
    <section className='card'><h2>Create organization</h2><input aria-label='organization name' value={name} onChange={(e) => setName(e.target.value)}/><button onClick={() => void create()}>Create</button></section>
    <OrgDirectory items={items} onSwitch={(id) => void api(`/orgs/${id}/switch`, { method: 'POST' }).then(load)}/>
    <JoinableOrgRows items={joinable} onJoin={(id) => void api(`/orgs/${id}/join-domain`, { method: 'POST' }).then(load)}/>
    {active && <section className='card' aria-label='active organization'><h2>{active.name}</h2>
      <MemberRows org={active} onRole={(userId, role) => void api(`/orgs/${active.id}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }).then(load)} onRemove={(userId) => void api(`/orgs/${active.id}/members/${userId}`, { method: 'DELETE' }).then(load)}/>
      {canManageMembers(active.role) && <><h3>Invite by email</h3><input aria-label='invite email' value={email} onChange={(e) => setEmail(e.target.value)}/><select aria-label='invite role' value={inviteRole} onChange={(e) => setInviteRole(e.target.value as OrgRole)}><option value='member'>member</option><option value='admin'>admin</option><option value='owner'>owner</option></select><button onClick={() => void invite()}>Invite</button>{inviteToken && <p>Invite token: <code>{inviteToken}</code></p>}
      <h3>Pending invites</h3>{active.invites.map((x) => <div className='row' key={x.id}><span>{x.email} · {x.role}</span><button onClick={() => void api(`/orgs/${active.id}/invites/${x.id}/revoke`, { method: 'POST' }).then(load)}>Revoke</button></div>)}
      <h3>Verified domains</h3><input aria-label='domain' value={domain} onChange={(e) => setDomain(e.target.value)}/><button onClick={() => void api(`/orgs/${active.id}/domains`, { method: 'POST', body: JSON.stringify({ domain }) }).then((x) => { setDomain(''); setDomainToken(x.verificationToken); return load(); })}>Add domain</button>{domainToken && <p>Add DNS TXT <code>_flotilla.&lt;domain&gt;</code>: <code>flotilla-verification={domainToken}</code></p>}{active.domains.map((x) => <div className='row' key={x.domain}><span>{x.domain} · {x.verified ? 'verified' : 'pending'}</span>{!x.verified && <button onClick={() => void api(`/orgs/${active.id}/domains/verify`, { method: 'POST', body: JSON.stringify({ domain: x.domain }) }).then(load)}>Verify</button>}</div>)}</>}
    </section>}
  </main>;
}
export default { path: '/orgs', element: <OrgsPage/>, nav: 'Orgs' };
