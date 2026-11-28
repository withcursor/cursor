import { scrub } from '@flotilla/core/kernel/scrub';

export type AuditEntry = { id: number; at: string; userId: string | null; threadId: string | null; runId: string | null; tool: string; target: string | null; classification: string; decision: string; approvalId: string | null; detail?: unknown };
export type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
const cleanTarget = (target: unknown) => target == null ? null : String(scrub(String(target), {})).slice(0, 2048);

export class AgentAuditService {
  constructor(private deps: { pool: Queryable }) {}
  async record(input: { userId?: string | null; threadId?: string | null; runId?: string | null; tool: string; target?: unknown; classification: string; decision: string; approvalId?: string | null; detail?: unknown }): Promise<void> {
    if (!/^(allow|ask|deny|error)$/.test(input.decision)) throw new Error('invalid audit decision');
    await this.deps.pool.query('INSERT INTO agent_audit (user_id,thread_id,run_id,tool,target,classification,decision,approval_id,detail) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [input.userId ?? null, input.threadId ?? null, input.runId ?? null, input.tool, cleanTarget(input.target), input.classification, input.decision, input.approvalId ?? null, JSON.stringify(scrub(input.detail ?? {}, this.depsSecrets()) as unknown)]);
  }
  private depsSecrets(): Record<string,string> { return {}; }
  async list(userId: string, opts: { threadId?: string; limit?: number; beforeId?: number } = {}): Promise<AuditEntry[]> {
    const rows = await this.deps.pool.query(`SELECT id,at,user_id as "userId",thread_id as "threadId",run_id as "runId",tool,target,classification,decision,approval_id as "approvalId",detail FROM agent_audit WHERE user_id=$1 AND ($2::text IS NULL OR thread_id=$2) AND ($4::int IS NULL OR id<$4) ORDER BY id DESC LIMIT $3`, [userId, opts.threadId ?? null, Math.min(opts.limit ?? 100, 500), opts.beforeId ?? null]);
    return (rows.rows as never as AuditEntry[]).map((x) => ({ ...x, target: cleanTarget(x.target), detail: scrub(x.detail ?? {}, {}) as unknown }));
  }
}
