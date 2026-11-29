import{Hono}from'hono';import{linearStore}from'./linear.route.js';import{linearSyncStore}from'./linear-sync.route.js';
export function createLinearEventsRoute(getStore=()=>linearStore()){const app=new Hono();app.post('/linear/webhooks/delegate',async c=>(async()=>{const out=await getStore().delegate(await c.req.text(),c.req.header('linear-signature')??'');if(out.workspaceId&&out.issueId)await linearSyncStore().start(String(out.workspaceId),String(out.issueId),String(out.threadId));return c.json(out,201)})());return{basePath:'/api/v1',app,public:true}}
export default createLinearEventsRoute();
