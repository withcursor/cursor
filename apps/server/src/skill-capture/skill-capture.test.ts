import { describe, expect, it } from 'vitest';
import { SkillCaptureService, skillMarkdown } from './index.js';

const tokens = { authenticate: (token?: string) => token === 'tok' ? { runId: 'r', captainId: 'cap', userId: 'u' } : null } as never;
function fixture() {
  const approvals: Array<Record<string, any>> = []; const drive: Record<string, string> = {}; const mounted: Record<string, string>[] = [];
  const pool = { async query(sql: string, p: unknown[] = []) {
    if (sql.startsWith('INSERT INTO approvals')) { approvals.push({ id: p[0], detail: JSON.parse(String(p[4])), answer: null }); return { rows: [] }; }
    if (sql.startsWith('SELECT approvals.id,detail,answer')) return { rows: approvals.filter((x) => x.answer) };
    if (sql.startsWith('UPDATE approvals')) { const x = approvals.find((a) => a.id === p[0]); if (x) x.mounted = true; return { rows: [], rowCount: x ? 1 : 0 }; }
    return { rows: [], rowCount: 0 };
  } };
  const driveStore = { async save(scope: unknown, path: string, data: Buffer) { drive[path] = data.toString(); } };
  const skills = { async save(_u: string, w: { folder: string; files: Record<string, string> }) { mounted.push(w.files); } };
  return { approvals, drive, mounted, svc: new SkillCaptureService({ pool, tokens, drive: driveStore, skills } as never) };
}

describe('skill capture', () => {
  it('writes approval-boundary preserving markdown drafts', () => {
    const md = skillMarkdown({ name: 'triage-pr', description: 'Triage a PR', steps: ['read diff', 'run tests'], validate: 'tests pass', approvalBoundaries: ['never merge'] });
    expect(md).toContain('never merge'); expect(md).toContain('1. read diff');
    expect(() => skillMarkdown({ name: 'bad name', description: 'x', steps: ['x'] })).toThrow('invalid');
  });
  it('saves draft and approval before mounting', async () => {
    const f = fixture(); const out = await f.svc.call('tok', 'skill.save', { name: 'triage-pr', description: 'Triage', steps: ['read'], approvalBoundaries: ['ask before merge'] });
    expect(out.status).toBe(200); expect(f.approvals).toHaveLength(1); expect(f.mounted).toHaveLength(0); expect(Object.values(f.drive)[0]).toContain('ask before merge');
  });
  it('mounts only after approval and leaves denial unmounted but auditable', async () => {
    const f = fixture(); await f.svc.call('tok', 'skill.save', { name: 'one', description: 'One', steps: ['x'] });
    f.approvals[0].answer = { optionId: 'deny' };
    expect((await f.svc.syncApprovals('u')).denied).toEqual(['one']); expect(f.mounted).toHaveLength(0); expect(f.approvals[0].detail.kind).toBe('skill-capture');
    await f.svc.call('tok', 'skill.save', { name: 'two', description: 'Two', steps: ['x'] });
    f.approvals[1].answer = { optionId: 'approve' };
    expect((await f.svc.syncApprovals('u')).mounted).toEqual(['two']); expect(f.mounted).toHaveLength(1); expect(f.mounted[0]['SKILL.md']).toContain('# two');
  });
  it('requires a per-run token for skill.save', async () => {
    const f = fixture(); expect((await f.svc.call(undefined, 'skill.save', {})).status).toBe(401);
  });
});
