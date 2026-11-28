import { describe, expect, it } from 'vitest';
import { AgentAuditService, type Queryable } from './index.js';

function db() { const rows: Record<string, unknown>[] = []; const pool: Queryable = { async query(sql: string, p: unknown[] = []) { if (sql.startsWith('INSERT')) rows.push({ userId: p[0], threadId: p[1], tool: p[3], target: p[4], decision: p[6], approvalId: p[7] }); if (sql.startsWith('SELECT')) return { rows: rows.filter((x) => x.userId === p[0] && (!p[1] || x.threadId === p[1])) }; return { rows: [] }; } }; return { pool, rows }; }

describe('agent audit', () => {
  it('records scrubbed append-only decisions and lists them by owner/thread', async () => {
    const f = db(); const svc = new AgentAuditService({ pool: f.pool });
    await svc.record({ userId: 'u', threadId: 't', runId: 'r', tool: 'web.fetch', target: 'https://x/?token=secret', classification: 'read', decision: 'allow' });
    await svc.record({ userId: 'u', threadId: 'other', tool: 'browser.type', target: 'password=abc', classification: 'credential-entry', decision: 'ask', approvalId: 'a' });
    const rows = await svc.list('u', { threadId: 't' });
    expect(rows).toHaveLength(1); expect(rows[0].decision).toBe('allow'); expect(f.rows[1].approvalId).toBe('a');
  });
  it('rejects unknown decisions instead of mutating existing rows', async () => {
    const f = db(); const svc = new AgentAuditService({ pool: f.pool });
    await svc.record({ userId: 'u', tool: 'x', classification: 'read', decision: 'allow' });
    await expect(svc.record({ userId: 'u', tool: 'x', classification: 'read', decision: 'update' })).rejects.toThrow('invalid');
    expect(f.rows).toHaveLength(1);
  });
});
