import{Hono,type Context}from'hono';import pg from'pg';import{LinearStore,type LinearApi}from'../linear/index.js';
const user=(c:Context)=>c.get('userId')as string;let one:LinearStore|null=null;const api:LinearApi=async(method,body)=>{const r=await fetch(`https://api.linear.app/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return r.json()};
export function linearStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new LinearStore(new pg.Pool({connectionString:databaseUrl}),api,process.env.LINEAR_WEBHOOK_SECRET??'dev-secret');return one}
export function createLinearRoute(getStore=()=>linearStore()){const app=new Hono();app.post('/orgs/:org/linear/connect',async c=>c.json(await getStore().connect(c.req.param('org'),await c.req.json(),user(c)),201));return{basePath:'/api/v1',app,public:false}}
export default createLinearRoute();
