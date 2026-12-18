import { Hono } from 'hono';
import pg from 'pg';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ensureMirror } from '../git/mirror.js';
import { canViewThread, viewable } from '../thread-api/access.js';

function camel(row: Record<string, unknown>): Record<string, unknown> { return Object.fromEntries(Object.entries(row).map(([k,v]) => [k.replace(/_([a-z])/g, (_,x) => x.toUpperCase()), v])); }
function userId(c: unknown): string { return (c as { get(key: string): string }).get('userId'); }
const exec = promisify(execFile);

export function createReadRoute(pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla' })) {
  const app = new Hono();
  app.get('/threads', async (c) => {
    const rows = await pool.query('SELECT * FROM threads WHERE owner_id=$1 ORDER BY created_at,id', [userId(c)]);
    return c.json(rows.rows.map(camel));
  });
  app.get('/threads/:id', async (c) => {
    const rows = await pool.query(`SELECT t.* FROM threads t WHERE t.id=$1 AND ${viewable('$2')}`, [c.req.param('id'), userId(c)]);
    return rows.rows[0] ? c.json(camel(rows.rows[0])) : c.json({ error: 'not found' }, 404);
  });
  app.get('/threads/:id/diff', async (c) => {
    const rows = await pool.query(`SELECT t.id,t.branch,p.id project_id,p.repo,p.trust FROM threads t JOIN projects p ON p.id=t.project_id WHERE t.id=$1 AND t.branch IS NOT NULL AND ${viewable('$2')}`, [c.req.param('id'), userId(c)]);
    const row = rows.rows[0] as { branch?: string; project_id?: string; repo?: { baseBranch?: string }; trust?: 'trusted'|'untrusted' } | undefined;
    if (!row?.branch || !row.project_id || !row.repo) return c.json({ error: 'diff not found' }, 404);
    try {
      const project = { id: row.project_id, repo: row.repo, trust: row.trust ?? 'untrusted', token: process.env.GITHUB_TOKEN } as never;
      const mirror = await ensureMirror(project, process.env.FLOTILLA_MIRROR_ROOT ?? '/data/mirrors');
      const base = row.repo.baseBranch ?? 'main';
      const out = await exec('git', ['--git-dir', mirror, 'diff', '--no-color', `${base}...${row.branch}`, '--'], { maxBuffer: 64 * 1024 * 1024 });
      return c.json({ branch: row.branch, base, patch: out.stdout });
    } catch {
      return c.json({ branch: row.branch, base: row.repo.baseBranch ?? 'main', patch: '' });
    }
  });
  app.get('/threads/:id/messages', async (c) => {
    if (!(await canViewThread(pool, c.req.param('id'), userId(c)))) return c.json({ error: 'not found' }, 404);
    const after = Number(c.req.query('after') ?? 0);
    const limit = Number(c.req.query('limit') ?? 100);
    if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1) {
      return c.json({ error: 'after must be a non-negative integer and limit a positive integer' }, 400);
    }
    const rows = await pool.query(`SELECT id,thread_id,seq,run_id,kind,at,source,trust,payload,request_id FROM events WHERE thread_id=$1 AND seq>$2::bigint AND EXISTS (SELECT 1 FROM threads t WHERE t.id=$1 AND ${viewable('$4')}) ORDER BY seq LIMIT $3`, [c.req.param('id'), after, Math.min(limit, 500), userId(c)]);
    return c.json(rows.rows.map(camel));
  });
  app.get('/approvals', async (c) => {
    const state = c.req.query('state');
    const rows = await pool.query('SELECT a.* FROM approvals a JOIN threads t ON t.id=a.thread_id WHERE t.owner_id=$1 AND ($2::text IS NULL OR a.state=$2) ORDER BY a.id', [userId(c), state ?? null]);
    return c.json(rows.rows.map(camel));
  });
  return { basePath: '/api/v1', app, public: false };
}
export default createReadRoute();
