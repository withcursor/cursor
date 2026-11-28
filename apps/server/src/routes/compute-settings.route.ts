import { Hono, type Context } from 'hono';
import { ComputeSettingsService, HostdComputeDriver } from '../compute-settings/index.js';
import { defaultRunner } from './threads.route.js';

const userId=(c:Context)=>c.get('userId') as string;
export function createComputeSettingsRoute(service?:()=>ComputeSettingsService){
 const svc=()=>service?.()??new ComputeSettingsService({pool:defaultRunner().pool as never,backend:()=>process.env.FLOTILLA_HOSTD_TOKEN_FILE?new HostdComputeDriver({socketPath:process.env.FLOTILLA_HOSTD_SOCKET??'/run/flotilla/hostd.sock',tokenFile:process.env.FLOTILLA_HOSTD_TOKEN_FILE}):null});
 const app=new Hono();
 app.get('/settings/compute',async c=>c.json({settings:await svc().settings(),capacity:await svc().capacity()}));
 app.put('/settings/compute',async c=>c.json(await svc().setSettings(userId(c),await c.req.json())));
 app.get('/settings/compute/captains',async c=>c.json({items:await svc().captains(userId(c))}));
 app.put('/settings/compute/captains/:id',async c=>{const out=await svc().configure(userId(c),c.req.param('id'),await c.req.json());return c.json(out,out.ok?200:409)});
 app.post('/settings/compute/captains/:id/:action',async c=>{const action=c.req.param('action');if(!['start','sleep','snapshot','recreate','destroy'].includes(action))return c.json({error:'unknown action'},404);return c.json(await svc().action(userId(c),c.req.param('id'),action as never,await c.req.json().catch(()=>({}))))});
 return{basePath:'/api/v1',app,public:false};
}
export default createComputeSettingsRoute();
