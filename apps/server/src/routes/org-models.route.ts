import { Hono,type Context } from 'hono';
import { orgModelsStore,modeRequest,requestWithTierFallback } from '../org-models/index.js';
const user=(c:Context)=>c.get('userId') as string;const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as any;
export function createOrgModelsRoute(store=()=>orgModelsStore()){
 const app=new Hono();
 app.get('/orgs/:id/model-settings',async c=>c.json(await store().settings(c.req.param('id'),user(c))));
 app.put('/orgs/:id/model-settings',async c=>c.json(await store().putSettings(c.req.param('id'),user(c),await body(c))));
 app.post('/orgs/:id/azure-connections',async c=>c.json(await store().createAzureConnection(c.req.param('id'),user(c),await body(c)),201));
 app.get('/orgs/:id/azure-connections/:connectionId/models',async c=>c.json({items:await store().listAzureModels(c.req.param('id'),user(c),c.req.param('connectionId'))}));
 app.get('/model-modes/:mode',async c=>c.json(modeRequest(c.req.param('mode'))));
 app.post('/model-modes/request',async c=>{const b=await body(c);const base=modeRequest(String(b.mode??''));const out=await requestWithTierFallback({...base,...b},async()=>({ok:true}));return c.json(out)});
 return{basePath:'/api/v1',app,public:false};
}
export default createOrgModelsRoute();
