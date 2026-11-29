import{Hono}from'hono';import pg from'pg';import{LinearSyncStore,type LinearSyncApi}from'../linear-sync/index.js';
let one:LinearSyncStore|null=null;const api:LinearSyncApi=async(method,body)=>{const r=await fetch(`https://api.linear.app/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return r.json()};
export function linearSyncStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new LinearSyncStore(new pg.Pool({connectionString:databaseUrl}),api,{async interrupt(){throw new Error('runner unconfigured')}},process.env.LINEAR_SYNC_SECRET??'dev-secret');return one}
export function createLinearSyncRoute(getStore=()=>linearSyncStore()){const app=new Hono();app.post('/linear-sync/webhook',async c=>c.json(await getStore().webhook(await c.req.text(),c.req.header('linear-signature')??'')));return{basePath:'/api/v1',app,public:true}}
export default createLinearSyncRoute();
