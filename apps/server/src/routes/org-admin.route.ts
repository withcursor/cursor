import { Hono,type Context } from 'hono';
import { orgAdminStore } from '../org-admin/index.js';
const user=(c:Context)=>c.get('userId') as string;const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as any;
export function createOrgAdminRoute(store=()=>orgAdminStore()){
 const app=new Hono();
 app.get('/orgs/:id/admin-settings',async c=>c.json(await store().settings(c.req.param('id'),user(c))));
 app.put('/orgs/:id/admin-settings',async c=>c.json(await store().putSettings(c.req.param('id'),user(c),await body(c))));
 app.post('/orgs/:id/resources',async c=>c.json(await store().createResource(c.req.param('id'),user(c),await body(c)),201));
 app.get('/orgs/:id/resources',async c=>c.json(await store().listResources(c.req.param('id'),user(c))));
 app.post('/resources/:type/:id/private',async c=>c.json(await store().setVisibility(c.req.param('type') as never,c.req.param('id'),'private',user(c))));
 app.post('/resources/:type/:id/shared',async c=>c.json(await store().setVisibility(c.req.param('type') as never,c.req.param('id'),'shared',user(c))));
 app.get('/resources/:type/:id',async c=>c.json(await store().getResource(c.req.param('type') as never,c.req.param('id'),user(c))));
 app.post('/orgs/:id/service-users',async c=>c.json(await store().createServiceUser(c.req.param('id'),user(c),await body(c)),201));
 app.post('/service-users/:id/tokens',async c=>c.json(await store().serviceToken(c.req.param('id'),user(c)),201));
 app.post('/orgs/:id/members/:member/remove',async c=>{await store().removeMember(c.req.param('id'),user(c),c.req.param('member'));return c.body(null,204)});
 app.get('/orgs/:id/departed-work',async c=>c.json(await store().departedWork(c.req.param('id'),user(c))));
 app.post('/resources/:type/:id/transfer',async c=>c.json(await store().transfer(c.req.param('type') as never,c.req.param('id'),user(c),String((await body(c)).to??''))));
 app.post('/orgs/:id/delete',async c=>{await store().deleteOrg(c.req.param('id'),user(c));return c.body(null,204)});
 app.post('/orgs/:id/restore',async c=>{await store().restoreOrg(c.req.param('id'),user(c));return c.body(null,204)});
 app.post('/account/delete',async c=>{await store().deleteAccount(user(c));return c.body(null,204)});
 app.get('/orgs/:id/audit-log',async c=>c.json({items:await store().auditLog(c.req.param('id'),user(c))}));
 return{basePath:'/api/v1',app,public:false};
}
export default createOrgAdminRoute();
