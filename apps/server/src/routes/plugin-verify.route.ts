import { Hono, type Context } from 'hono';
import pg from 'pg';
import { PluginVerificationService } from '../plugin-verify/index.js';

let one: PluginVerificationService | null = null;
export function pluginVerificationService(databaseUrl = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla') { one ??= new PluginVerificationService(new pg.Pool({ connectionString: databaseUrl, max: 2 })); return one }
export function createPluginVerifyRoute(getService = () => pluginVerificationService()) {
  const app = new Hono();
  app.post('/mcp/plugins/verify', async (c: Context) => {
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body?.manifest || typeof body.manifest !== 'object' || Array.isArray(body.manifest)) return c.json({ error: { kind: 'ValidationFailed', message: 'manifest object is required' } }, 400);
    return c.json(await getService().verify(body.manifest as Record<string, unknown>));
  });
  app.get('/mcp/plugins/:key/verification', async (c: Context) => c.json({ items: await getService().history(c.req.param('key') ?? '') }));
  return { basePath: '/api/v1', app, public: false };
}
export default createPluginVerifyRoute();
