import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';

type Row = Record<string, any>;
export type DependencyReaderCredential = { id: string; userId: string; name: string; repos: string[]; readOnly: true; createdAt: string };
export type IssuedDependencyReaderCredential = DependencyReaderCredential & { token: string };
const id = () => `drc_${randomBytes(8).toString('hex')}`;
const repoRe = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const same = (a: string, b: string) => { const x=Buffer.from(a); const y=Buffer.from(b); return x.length===y.length && timingSafeEqual(x,y) };
export function validateDependencyRepos(input: unknown): string[] {
  if (!Array.isArray(input) || !input.length || input.length > 100 || input.some((r) => typeof r !== 'string' || !repoRe.test(r))) throw new Error('repos must be 1-100 owner/repo names');
  return [...new Set(input as string[])];
}
export class DependencyReaderService {
  constructor(readonly pool: pg.Pool) {}
  private async q(sql: string, args: unknown[] = []) { return (await this.pool.query(sql, args)).rows as Row[] }
  private view(r: Row): DependencyReaderCredential { return { id: r.id, userId: r.user_id, name: r.name, repos: r.repos as string[], readOnly: true, createdAt: new Date(r.created_at).toISOString() } }
  async issue(userId: string, name: string, reposInput: unknown): Promise<IssuedDependencyReaderCredential> {
    const repos = validateDependencyRepos(reposInput);
    if (!name.trim() || name.length > 100) throw new Error('name must be 1-100 characters');
    const token = `fldr_${randomBytes(24).toString('base64url')}`;
    const [r] = await this.q('INSERT INTO dependency_reader_credentials (id,user_id,name,repos,token_hash,read_only) VALUES ($1,$2,$3,$4,$5,true) RETURNING *', [id(),userId,name.trim(),JSON.stringify(repos),hash(token)]);
    return { ...this.view(r), token };
  }
  async authorize(token: string, repo: string, operation: 'read' | 'write'): Promise<boolean> {
    if (operation !== 'read' || !repoRe.test(repo)) return false;
    const rows = await this.q('SELECT token_hash,repos FROM dependency_reader_credentials WHERE revoked_at IS NULL AND read_only=true');
    return rows.some((r) => same(String(r.token_hash), hash(token)) && (r.repos as string[]).includes(repo));
  }
  async list(userId: string): Promise<DependencyReaderCredential[]> { return (await this.q('SELECT * FROM dependency_reader_credentials WHERE user_id=$1 AND revoked_at IS NULL ORDER BY created_at', [userId])).map((r) => this.view(r)) }
}
