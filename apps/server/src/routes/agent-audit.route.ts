import { Hono, type Context } from 'hono';
import { AgentAuditService, type Queryable } from '../agent-audit/index.js';
import { defaultRunner } from './threads.route.js';

const userId = (c: Context) => c.get('userId') as string;
export function createAgentAuditRoute(pool: Queryable | (() => Queryable) = () => defaultRunner().pool as never) {
  const svc = () => new AgentAuditService({ pool: typeof pool === 'function' ? pool() : pool });
  const app = new Hono();
  app.get('/audit', async (c) => c.json({ items: await svc().list(userId(c), { threadId: c.req.query('threadId') || undefined, limit: Number(c.req.query('limit')) || 100, beforeId: Number(c.req.query('beforeId')) || undefined }), retention: 'not implemented' }));
  return { basePath: '/api/v1', app, public: false };
}
export default createAgentAuditRoute();
