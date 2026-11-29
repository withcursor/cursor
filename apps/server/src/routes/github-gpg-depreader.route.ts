import { Hono, type Context } from 'hono';
import pg from 'pg';
import { apiError } from '../api-platform/types.js';
import { DependencyReaderService } from '../dependency-reader/index.js';
import { GitHubSigningStore } from '../github-signing/index.js';

const user = (c: Context) => c.get('userId') as string;
let signing: GitHubSigningStore | null = null; let deps: DependencyReaderService | null = null;
export function githubSigningStore(databaseUrl = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla') { signing ??= new GitHubSigningStore(new pg.Pool({ connectionString: databaseUrl, max: 2 })); return signing }
export function dependencyReaderService(databaseUrl = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla') { deps ??= new DependencyReaderService(new pg.Pool({ connectionString: databaseUrl, max: 2 })); return deps }
export function createGitHubGpgDependencyReaderRoute(getSigning = () => githubSigningStore(), getDeps = () => dependencyReaderService()) {
  const app = new Hono();
  app.post('/github/signing-key', async (c) => c.json(await getSigning().ensure(user(c)), 201));
  app.get('/github/signing-key/public', async (c) => { const key = await getSigning().get(user(c)); return key ? c.json({ publicKey: key.publicKey, fingerprint: key.fingerprint }) : apiError(c, 'NotFound', 'signing key not found') });
  app.post('/dependency-reader/credentials', async (c) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    try { c.header('x-flotilla-redact-keys','token'); return c.json(await getDeps().issue(user(c), String(body?.name ?? ''), body?.repos), 201) } catch (error) { return apiError(c, 'ValidationFailed', error instanceof Error ? error.message : String(error)) }
  });
  app.get('/dependency-reader/credentials', async (c) => c.json({ items: await getDeps().list(user(c)) }));
  return { basePath: '/api/v1', app, public: false };
}
export default createGitHubGpgDependencyReaderRoute();
