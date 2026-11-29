import{Hono}from'hono';import{DeviceResilienceStore}from'../device-resilience/index.js';import{devicesPairingStore}from'../devices-pairing/index.js';import pg from'pg';
let one:DeviceResilienceStore|null=null;export function resilienceStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new DeviceResilienceStore(new pg.Pool({connectionString:databaseUrl}));return one}
export function createDeviceResilienceRoute(getStore=()=>resilienceStore(),pairing=devicesPairingStore()){const app=new Hono();const auth=async(c:any)=>{const token=c.req.header('authorization')?.replace(/^Bearer /,'')??'';return pairing.deviceByToken(token)};const body=async(c:any)=>(await c.req.json().catch(()=>({})))as any;
 app.post('/device-resilience/checkpoints',async c=>{const d=await auth(c);const b=await body(c);return c.json(await getStore().saveCheckpoint(d.owner_id,d.id,String(b.threadId),b.bundle),201)});
 app.post('/device-resilience/reconcile',async c=>{const d=await auth(c);const b=await body(c);return c.json(await getStore().reconcile(d.owner_id,String(b.threadId)))});
 app.post('/device-resilience/import-history',async c=>{const d=await auth(c);const b=await body(c);return c.json(await getStore().importHistory(d.owner_id,d.id,b),201)});
 return{basePath:'/api/v1',app,public:true}}
export default createDeviceResilienceRoute();
