import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { activeOnly, canManageMembers, JoinableOrgRows, memberRoleChoices, MemberRows, OrgDirectory, type OrgDetail, type OrgSummary } from './index.js';

const items: OrgSummary[] = [
  { id: 'org_a', name: 'First', role: 'owner', active: false },
  { id: 'org_b', name: 'Second', role: 'owner', active: true }
];
const org: OrgDetail = { id: 'org_b', name: 'Second', role: 'owner', members: [
  { userId: 'u1', email: 'owner@x.test', role: 'owner' }, { userId: 'u2', email: 'member@x.test', role: 'member' }
], invites: [], domains: [] };

describe('organization web core', () => {
  it('CAPY-364: renders multiple orgs with exactly the active one selected', () => {
    expect(activeOnly(items).map((x) => x.id)).toEqual(['org_b']);
    const html = renderToStaticMarkup(<OrgDirectory items={items} onSwitch={() => undefined}/>);
    expect(html).toContain('First'); expect(html).toContain('Second · owner · active'); expect(html).toContain('Switch');
  });
  it('CAPY-359: eligible nonmember organizations render a domain join action', () => {
    const html = renderToStaticMarkup(<JoinableOrgRows items={[{ id: 'org_j', name: 'Joinable', domain: 'example.com' }]} onJoin={() => undefined}/>);
    expect(html).toContain('Join with verified email domain'); expect(html).toContain('Joinable · example.com'); expect(html).toContain('Join');
  });
  it('CAPY-357/360: owner/admin/member role choices and management controls follow the actor role', () => {
    expect(memberRoleChoices('owner')).toEqual(['owner', 'admin', 'member']);
    expect(memberRoleChoices('admin')).toEqual(['admin', 'member']);
    expect(canManageMembers('member')).toBe(false);
    const html = renderToStaticMarkup(<MemberRows org={org} onRole={() => undefined} onRemove={() => undefined}/>);
    expect(html).toContain('owner@x.test'); expect(html).toContain('member@x.test'); expect(html).toContain('Remove');
  });
});
