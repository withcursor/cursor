import{Hono}from'hono';import{linearStore}from'./linear.route.js';
export function createLinearEventsRoute(getStore=()=>linearStore()){const app=new Hono();app.post('/linear/webhooks/delegate',async c=>c.json(await getStore().delegate(await c.req.text(),c.req.header('linear-signature')??''),201));return{basePath:'/api/v1',app,public:true}}
export default createLinearEventsRoute();
