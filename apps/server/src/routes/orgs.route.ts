import { Hono, type Context } from 'hono';
import { orgStore } from '../orgs/index.js';

const userId = (c: Context) => c.get('userId') as string;
const body = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>;

/** Organization membership, invitations, verified-domain joins and active-org switching. */
export function createOrgsRoute(store = () => orgStore()) {
  const app = new Hono();
  app.post('/orgs', async (c) => c.json(await store().create(userId(c), await body(c)), 201));
  app.get('/orgs', async (c) => c.json(await store().list(userId(c))));
  app.get('/orgs/active', async (c) => c.json(await store().active(userId(c))));
  app.get('/orgs/joinable', async (c) => c.json(await store().joinable(userId(c))));
  app.post('/orgs/:id/switch', async (c) => c.json(await store().switch(c.req.param('id'), userId(c))));
  app.post('/orgs/:id/invites', async (c) => c.json(await store().invite(c.req.param('id'), userId(c), await body(c)), 201));
  app.post('/orgs/:id/invites/:invite/revoke', async (c) => { await store().revokeInvite(c.req.param('id'), c.req.param('invite'), userId(c)); return c.body(null, 204); });
  app.post('/invites/accept', async (c) => c.json(await store().acceptInvite(String((await body(c)).token ?? ''), userId(c))));
  app.post('/orgs/:id/domains', async (c) => c.json(await store().addDomain(c.req.param('id'), userId(c), (await body(c)).domain), 201));
  app.post('/orgs/:id/domains/verify', async (c) => c.json(await store().verifyDomain(c.req.param('id'), userId(c), (await body(c)).domain)));
  app.post('/orgs/:id/join-domain', async (c) => c.json(await store().joinByDomain(c.req.param('id'), userId(c)), 201));
  app.patch('/orgs/:id/members/:member', async (c) => c.json(await store().setRole(c.req.param('id'), userId(c), c.req.param('member'), (await body(c)).role)));
  app.delete('/orgs/:id/members/:member', async (c) => { await store().remove(c.req.param('id'), userId(c), c.req.param('member')); return c.body(null, 204); });
  return { basePath: '/api/v1', app, public: false };
}
export default createOrgsRoute();
