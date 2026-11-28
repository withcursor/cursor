import { Hono } from 'hono';
import type { ComputerProxyService } from '../computer-proxy/index.js';

export function createComputerMcpRoute(endpoint: Pick<ComputerProxyService,'call'>) {
  const app = new Hono();
  app.post('/mcp/computer/call', async (c) => {
    const auth = c.req.header('authorization')?.startsWith('Bearer ') ? c.req.header('authorization')!.slice(7) : undefined;
    const body = await c.req.json().catch(() => ({})) as { name?: string; arguments?: Record<string, unknown> };
    const out = await endpoint.call(auth, String(body.name ?? ''), body.arguments ?? {});
    return c.json(out.body as never, out.status as never);
  });
  return { basePath: '/api/v1', app, public: false };
}
export default createComputerMcpRoute({ async call() { return { status: 503, body: { error: 'computer proxy not configured' } }; } });
