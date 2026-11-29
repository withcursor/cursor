import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { EventStore } from '../events/store.js';
import { fakeAdapter } from '@flotilla/adapter-fake';
import { ThreadRunner } from '../runner/runner.js';
import { createCaptainsRoute } from '../routes/captains.route.js';

const exec=promisify(execFile);let container='';let pool:pg.Pool;let runner:ThreadRunner;let app:Hono;
const driver={startThreadContainer:async()=>({containerId:'fake'}),transport:()=>{throw new Error('not needed')},copyIn:async()=>undefined,copyOut:async()=>Buffer.from(''),stop:async()=>undefined};
async function call(path:string,body:unknown,user:string){const r=await app.request(`http://local/api/v1/captains${path==='/'?'':path}`,{method:'POST',headers:{'content-type':'application/json','x-user':user},body:JSON.stringify(body)});return{status:r.status,json:await r.json().catch(()=>null) as any}}
beforeAll(async()=>{
 container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();const port=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop();const url=`postgres://postgres@127.0.0.1:${port}/postgres`;
 for(let i=0;i<40;i++){try{const c=new pg.Client({connectionString:url});await c.connect();await c.end();break}catch{await new Promise(r=>setTimeout(r,250))}}
 await migrate(url);const store=new EventStore(url);pool=store.pool;runner=new ThreadRunner({store,driver:driver as never,adapters:new Map([['fake',fakeAdapter]])});
 await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_owner','owner@x','member'),('usr_member','member@x','member'),('usr_out','out@x','member')`);
 await pool.query(`INSERT INTO orgs (id,name,created_by) VALUES ('org_share','Share','usr_owner')`);
 await pool.query(`INSERT INTO org_members (org_id,user_id,role) VALUES ('org_share','usr_owner','owner'),('org_share','usr_member','member')`);
 await pool.query(`INSERT INTO projects (id,owner_id,name,repo,trust,budget,visibility) VALUES ('prj_shared','usr_owner','Shared','{}','untrusted','{}','private'),('prj_private','usr_owner','Private','{}','untrusted','{}','private')`);
 await pool.query(`INSERT INTO org_resources (org_id,type,resource_id,owner_id,visibility) VALUES ('org_share','project','prj_shared','usr_owner','shared'),('org_share','project','prj_private','usr_owner','private')`);
 app=new Hono();app.use('*',async(c,next)=>{c.set('userId' as never,c.req.header('x-user') as never);await next()});app.route('/api/v1/captains',createCaptainsRoute(pool,async x=>({id:'thr_mock',...x}) as never,async()=>undefined).app);
},30000);
afterAll(async()=>{await runner.drain();await pool.end();if(container)await exec('docker',['rm','-f',container]).catch(()=>undefined)});
it('CAPY-182: org members start threads and Captains in shared projects but private projects stay 404',async()=>{
 const thread=await runner.createThread({ownerId:'usr_member',projectId:'prj_shared',title:'member work',prompt:'hello',draft:true});
 expect(thread.project_id).toBe('prj_shared');
 await expect(runner.createThread({ownerId:'usr_member',projectId:'prj_private',title:'denied',prompt:'hello',draft:true})).rejects.toThrow('project not found');
 const captain=await call('/',{projectId:'prj_shared',title:'Member captain'},'usr_member');
 expect(captain.status).toBe(201);expect(captain.json).toMatchObject({project_id:'prj_shared',owner_id:'usr_member',role:'captain'});
 expect((await call('/',{projectId:'prj_private',title:'Denied captain'},'usr_member')).status).toBe(404);
 expect((await call('/',{projectId:'prj_shared',title:'Outsider captain'},'usr_out')).status).toBe(404);await pool.query(`UPDATE orgs SET deleted_at=now() WHERE id='org_share'`);expect((await call('/',{projectId:'prj_shared',title:'Deleted org captain'},'usr_member')).status).toBe(404);
});
