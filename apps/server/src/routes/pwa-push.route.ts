import { Hono, type Context } from 'hono';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';
import { AppearanceStore, WebPushService } from '../push/index.js';

const user=(c:Context)=>c.get('userId') as string;
export function createPwaPushRoute(pool=new pg.Pool({connectionString:process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla',max:3}),push=new WebPushService(pool),appearance=new AppearanceStore(pool)){
 const app=new Hono();
 const jsonBody=async(c:Context)=>{const x=await c.req.json().catch(()=>null);if(!x||typeof x!=='object'||Array.isArray(x))throw new ApiFailure('ValidationFailed','JSON object body required');return x as Record<string,unknown>};
 app.get('/push/vapid-public-key',async c=>c.json({publicKey:(await push.vapidKeys()).publicKey}));
 app.post('/push/subscriptions',async c=>c.json(await push.subscribe(user(c),await jsonBody(c) as any),201));
 app.get('/settings/appearance',async c=>c.json(await appearance.get(user(c))));
 app.put('/settings/appearance',async c=>c.json(await appearance.put(user(c),await jsonBody(c))));
 const owned=async(id:string,u:string)=>(await pool.query('SELECT id FROM projects WHERE id=$1 AND owner_id=$2',[id,u])).rows[0];
 const visible=async(id:string,u:string)=>(await pool.query(`SELECT id FROM projects WHERE id=$1 AND (owner_id=$2 OR visibility='shared' OR EXISTS (SELECT 1 FROM org_resources r JOIN org_members om ON om.org_id=r.org_id AND om.user_id=$2 WHERE r.resource_id=projects.id AND r.type='project' AND r.visibility='shared'))`,[id,u])).rows[0];
 app.put('/projects/:id/logo',async c=>{
  if(!await owned(c.req.param('id'),user(c)))throw new ApiFailure('NotFound','project not found');
  const type=(c.req.header('content-type')??'').split(';')[0];if(!['image/png','image/jpeg','image/webp'].includes(type))throw new ApiFailure('ValidationFailed','logo must be PNG, JPEG or WebP');
  const data=Buffer.from(await c.req.arrayBuffer());if(!data.length||data.length>512*1024)throw new ApiFailure('ValidationFailed','logo must be 1 byte to 512 KiB');
  await pool.query('INSERT INTO project_logos(project_id,content_type,data) VALUES($1,$2,$3) ON CONFLICT(project_id) DO UPDATE SET content_type=$2,data=$3,updated_at=now()',[c.req.param('id'),type,data]);
  return c.json({ok:true},201);
 });
 app.get('/projects/:id/logo',async c=>{
  if(!await visible(c.req.param('id'),user(c)))throw new ApiFailure('NotFound','project not found');
  const row=(await pool.query('SELECT content_type,data FROM project_logos WHERE project_id=$1',[c.req.param('id')])).rows[0];if(!row)throw new ApiFailure('NotFound','project logo not found');
  return c.body(new Uint8Array(row.data),200,{'content-type':row.content_type,'cache-control':'private, max-age=60'});
 });
 return{basePath:'/api/v1',app,public:false};
}
export default createPwaPushRoute();
