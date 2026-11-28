import { randomBytes } from 'node:crypto';
import type { RunTokenService } from '../captain/tools/tokens.js';

export type SkillSaveInput = { name: string; description: string; steps: string[]; validate?: string; approvalBoundaries?: string[] };
export type SkillDraft = { path: string; content: string; approvalId: string; mounted: boolean };
export type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> };
export type DriveWriter = { save(scope: { kind: 'user'; id: string }, path: string, data: Buffer, opts: { by: string; source: string }): Promise<unknown>; content?(item: unknown): Promise<Buffer> };
export type SkillMounter = { save(userId: string, w: { source: 'drive'; projectId?: null; folder: string; files: Record<string, string>; origin?: string }): Promise<unknown>; list?(userId: string, projectId: string | null): Promise<Array<{ name: string }>> };

const safeName = (name: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
export function skillMarkdown(input: SkillSaveInput): string {
  if (!safeName(input.name)) throw new Error('invalid skill name');
  if (!input.description.trim() || !input.steps.length) throw new Error('skill needs description and steps');
  return `---\nname: ${input.name}\ndescription: ${input.description.replace(/\n/g, ' ')}\n---\n\n# ${input.name}\n\n## Steps\n${input.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\n## Validate\n${input.validate ?? 'unverified'}\n\n## Approval boundaries\n${(input.approvalBoundaries ?? []).map((x) => `- ${x}`).join('\n') || '- none declared'}\n`;
}

export class SkillCaptureService {
  constructor(private deps: { pool: Queryable; tokens?: RunTokenService; drive: DriveWriter; skills: SkillMounter }) {}
  auth(token: string | undefined) { const x = this.deps.tokens?.authenticate(token); if (!x) throw new Error('unauthorized'); return x; }
  path(name: string) { return `/skills/${name}/SKILL.md`; }
  async saveDraft(userId: string, input: SkillSaveInput, threadId: string): Promise<SkillDraft> {
    const content = skillMarkdown(input); const path = this.path(input.name);
    await this.deps.drive.save({ kind: 'user', id: userId }, path, Buffer.from(content), { by: userId, source: 'agent' });
    const approvalId = `skcap_${randomBytes(8).toString('hex')}`;
    await this.deps.pool.query(`INSERT INTO approvals (id,thread_id,kind,question,options,blocking,state,detail) VALUES ($1,$2,'decision',$3,$4,true,'open',$5)`, [approvalId, threadId, `Save skill ${input.name}?`, JSON.stringify([{ id: 'approve', label: 'Approve' }, { id: 'deny', label: 'Deny' }]), JSON.stringify({ kind: 'skill-capture', userId, name: input.name, path, content })]);
    return { path, content, approvalId, mounted: false };
  }
  /** Applies answered skill-capture cards. Approved drafts become Drive-backed skills; denied drafts remain only in Drive/approvals. */
  async syncApprovals(userId: string): Promise<{ mounted: string[]; denied: string[]; errors: string[] }> {
    const rows = await this.deps.pool.query(`SELECT approvals.id,detail,answer FROM approvals JOIN threads ON threads.id=approvals.thread_id WHERE threads.owner_id=$1 AND kind='decision' AND state='answered' AND detail->>'kind'='skill-capture' AND detail->>'userId'=$1 AND detail->>'mountedAt' IS NULL`, [userId]);
    const mounted: string[] = []; const denied: string[] = []; const errors: string[] = [];
    for (const row of rows.rows) {
      const detail = row.detail as { name?: string; path?: string; content?: string };
      const approved = (row.answer as { optionId?: string } | null)?.optionId === 'approve';
      let failed = false;
      if (approved && detail.name && detail.content) {
        try {
          const prior = (await this.deps.pool.query(`SELECT files FROM skills WHERE owner_id=$1 AND project_id IS NULL AND source='drive' AND name=$2`, [userId, detail.name])).rows[0];
          await this.deps.skills.save(userId, { source: 'drive', projectId: null, folder: detail.name, files: { ...((prior?.files as Record<string, string> | undefined) ?? {}), 'SKILL.md': detail.content }, origin: 'skill-capture' });
          mounted.push(detail.name);
        } catch (err) { failed = true; errors.push(`${detail.name}: ${err instanceof Error ? err.message.slice(0, 160) : 'mount failed'}`); }
      } else if (detail.name) denied.push(detail.name);
      if (!failed) await this.deps.pool.query(`UPDATE approvals SET detail=jsonb_set(detail,'{mountedAt}',to_jsonb(now()::text)) WHERE id=$1`, [row.id]);
    }
    return { mounted, denied, errors };
  }
  tools() { return [{ name: 'skill.save', description: 'save a draft skill for owner approval', inputSchema: { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' }, steps: { type: 'array', items: { type: 'string' } }, validate: { type: 'string' }, approvalBoundaries: { type: 'array', items: { type: 'string' } } }, required: ['name', 'description', 'steps'] } }]; }
  async call(token: string | undefined, name: string, args: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    try {
      const run = this.auth(token); const userId = run.userId ?? run.captainId;
      if (name !== 'skill.save') return { status: 404, body: { error: 'unknown tool' } };
      const input = { name: String(args.name ?? ''), description: String(args.description ?? ''), steps: Array.isArray(args.steps) ? args.steps.map(String) : [], validate: args.validate == null ? undefined : String(args.validate), approvalBoundaries: Array.isArray(args.approvalBoundaries) ? args.approvalBoundaries.map(String) : [] };
      return { status: 200, body: await this.saveDraft(userId, input, run.captainId) };
    } catch (err) { return { status: err instanceof Error && err.message === 'unauthorized' ? 401 : 400, body: { error: err instanceof Error ? err.message : 'error' } }; }
  }
}
