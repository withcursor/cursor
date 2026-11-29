import{Hono}from'hono';import{slackStore}from'./slack.route.js';
export function createSlackEventsRoute(getStore=()=>slackStore()){const app=new Hono();app.post('/slack/events',async c=>{const body=await c.req.text();getStore().verify(c.req.header('x-slack-request-timestamp')??'',c.req.header('x-slack-signature')??'',body);const ev=JSON.parse(body);return c.json(await getStore().mention(ev.user??'slack-owner',ev))});return{basePath:'/api/v1',app,public:true}}
export default createSlackEventsRoute();
