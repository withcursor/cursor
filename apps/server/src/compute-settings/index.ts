import { randomBytes } from 'node:crypto';
import { connect } from 'node:net';
import { readFile } from 'node:fs/promises';
import type { ComputeDriver } from '@flotilla/core/compute/index';
import { detectHostCapacity, type Queryable } from '../compute-quota/index.js';
import { decideCompute, defaultReserve, type HostCapacity, type Quota } from '@flotilla/core/kernel/computeGuard';

export type AllocationState='absent'|'creating'|'running'|'sleeping'|'destroying'|'error'|'unknown';
export type ComputeSettings={mode:'off'|'on';backend:string;updatedAt?:string};
export type CaptainCompute={captainId:string;title?:string;enabled:boolean;computerId:string|null;backend:string;vcpus:number;ramMb:number;diskGb:number;state:AllocationState};
export type LifecycleAction='start'|'sleep'|'snapshot'|'recreate'|'destroy';
export type ActionResult={ok:true;state:AllocationState;snapshot?:string}|{approvalRequired:true;approvalId:string}|{ok:false;state:'unknown';error:string};
const id=()=>`apr_${randomBytes(8).toString('hex')}`;

/** Minimal hostd unix-socket ComputeDriver client. Never logs or persists the hostd token. */
export class HostdComputeDriver implements ComputeDriver{
 constructor(private opts:{socketPath:string;tokenFile:string}){}
 private async call(verb:string,args:Record<string,unknown>={}):Promise<never>{
  const token=(await readFile(this.opts.tokenFile,'utf8')).trim();
  return new Promise((resolve,reject)=>{
   const socket=connect(this.opts.socketPath);let raw='';let settled=false;
   const finish=(fn:()=>void)=>{if(!settled){settled=true;fn()}};
   socket.on('error',err=>finish(()=>reject(err)));
   socket.on('connect',()=>socket.write(`${JSON.stringify({token,verb,args})}\n`));
   socket.on('data',x=>{raw+=x.toString();try{const out=JSON.parse(raw.split('\n')[0]??'{}');finish(()=>{socket.destroy();if(!out.ok)reject(new Error(out.error??'hostd error'));else resolve(out.result)})}catch{/* incomplete response chunk */}});
   socket.on('close',()=>finish(()=>reject(new Error(raw?'hostd connection closed with a truncated response':'hostd connection closed without a response'))));
  });
 }
 capacity(){return this.call('capacity')} create(spec:never){return this.call('create',spec as never)} start(id:string){return this.call('start',{id})} stop(id:string){return this.call('stop',{id})} snapshot(id:string){return this.call('snapshot',{id})} restore(id:string,snapshot:string){return this.call('restore',{id,snapshot})} recreate(id:string){return this.call('recreate',{id})} destroy(id:string,opts?:{keepDisk?:boolean}){return this.call('destroy',{id,keepDisk:opts?.keepDisk!==false})} transport(id:string){return this.call('transport',{id})} cdpEndpoint(id:string){return this.call('cdpEndpoint',{id})}
}

const cleanState=(x:unknown):AllocationState=>['absent','creating','running','sleeping','destroying','error'].includes(String(x))?x as AllocationState:'unknown';
export class ComputeSettingsService{
 constructor(private deps:{pool:Queryable;backend(name:string):ComputeDriver|null;capacity?():Promise<HostCapacity>}){}
 private async assertOwner(userId:string,captainId:string){const r=await this.deps.pool.query('SELECT 1 FROM threads WHERE id=$1 AND owner_id=$2',[captainId,userId]);if(!r.rows[0])throw new Error('captain not found')}
 async settings():Promise<ComputeSettings>{const r=await this.deps.pool.query('SELECT mode,backend,updated_at as "updatedAt" FROM compute_settings WHERE id=true');return r.rows[0] as never??{mode:'off',backend:'auto'}}
 async setSettings(userId:string,input:{mode:'off'|'on';backend:string}):Promise<ComputeSettings>{const u=await this.deps.pool.query('SELECT role FROM users WHERE id=$1',[userId]);if((u.rows[0] as {role?:string}|undefined)?.role!=='admin')throw new Error('admin required');await this.deps.pool.query('INSERT INTO compute_settings (id,mode,backend,updated_at) VALUES (true,$1,$2,now()) ON CONFLICT (id) DO UPDATE SET mode=excluded.mode,backend=excluded.backend,updated_at=now()',[input.mode,input.backend]);return this.settings()}
 async capacity(){const cap=await (this.deps.capacity??detectHostCapacity)();const used=await this.deps.pool.query(`SELECT coalesce(sum(vcpus),0)::int vcpus,coalesce(sum(ram_mb),0)::int "ramMb",coalesce(sum(disk_gb),0)::int "diskGb" FROM computer_allocations WHERE state IN ('running','sleeping','creating')`);const u=used.rows[0] as never as {vcpus:number;ramMb:number;diskGb:number};return{capacity:cap,allocated:u,free:{vcpus:cap.vcpus-u.vcpus,ramMb:cap.ramMb-u.ramMb,diskGb:cap.diskFreeGb-u.diskGb}}}
 async captains(userId:string):Promise<CaptainCompute[]>{const r=await this.deps.pool.query(`SELECT c.thread_id as "captainId",t.title,a.computer_id as "computerId",coalesce(a.backend,'docker-isolated') backend,coalesce(a.vcpus,2) vcpus,coalesce(a.ram_mb,4096) "ramMb",coalesce(a.disk_gb,32) "diskGb",coalesce(a.state,'absent') state FROM captains c JOIN threads t ON t.id=c.thread_id LEFT JOIN computer_allocations a ON a.captain_id=c.thread_id WHERE t.owner_id=$1 ORDER BY t.title`,[userId]);return r.rows.map(x=>{const row=x as Record<string,unknown>;return{...row,enabled:!!row.computerId,state:cleanState(row.state)} as CaptainCompute})}
 async configure(userId:string,captainId:string,q:Quota):Promise<{ok:true}|{ok:false;reason:string}>{
  await this.assertOwner(userId,captainId);
  const cap=await (this.deps.capacity??detectHostCapacity)();const rows=await this.deps.pool.query(`SELECT captain_id as id,state,vcpus,ram_mb as "ramMb",disk_gb as "diskGb" FROM computer_allocations WHERE state='running' AND captain_id<>$1`,[captainId]);
  const d=decideCompute(cap,rows.rows as never,q,defaultReserve);if(d.decision!=='allow')return{ok:false,reason:d.reason};
  await this.deps.pool.query(`INSERT INTO computer_allocations (captain_id,vcpus,ram_mb,disk_gb) VALUES ($1,$2,$3,$4) ON CONFLICT (captain_id) DO UPDATE SET vcpus=excluded.vcpus,ram_mb=excluded.ram_mb,disk_gb=excluded.disk_gb,updated_at=now()`,[captainId,q.vcpus,q.ramMb,q.diskGb]);return{ok:true};
 }
 private async allocation(captainId:string){return (await this.deps.pool.query('SELECT * FROM computer_allocations WHERE captain_id=$1',[captainId])).rows[0] as Record<string,never>|undefined}
 private async approval(captainId:string,action:LifecycleAction){const approvalId=id();await this.deps.pool.query(`INSERT INTO approvals (id,thread_id,captain_id,kind,question,options,blocking,state,detail) VALUES ($1,$2,$2,'decision',$3,$4,true,'open',$5)`,[approvalId,captainId,`Approve compute ${action}?`,JSON.stringify([{id:'approve',label:'Approve'},{id:'deny',label:'Deny'}]),JSON.stringify({kind:'compute-lifecycle',action})]);return{approvalRequired:true as const,approvalId}}
 async action(userId:string,captainId:string,action:LifecycleAction,input:{approvalId?:string}={}):Promise<ActionResult>{
  await this.assertOwner(userId,captainId);
  const row=await this.allocation(captainId);if(!row)return{ok:false,state:'unknown',error:'computer allocation not found'};
  if(['destroy','recreate'].includes(action)){
   if(!input.approvalId)return this.approval(captainId,action);
   const a=(await this.deps.pool.query(`SELECT state,detail,answer FROM approvals WHERE id=$1 AND thread_id=$2`,[input.approvalId,captainId])).rows[0] as {state?:string;detail?:{kind?:string;action?:string};answer?:{optionId?:string}}|undefined;
   if(a?.state!=='answered'||a.detail?.kind!=='compute-lifecycle'||a.detail.action!==action||a.answer?.optionId!=='approve')return{ok:false,state:'unknown',error:'approval is not granted'};
  }
  const computerId=String(row.computer_id??`cmp-${captainId.toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/^[^a-z0-9]+/,'').slice(0,55)}`);
  try{
   const backend=this.deps.backend(String(row.backend??'docker-isolated'));if(!backend)return{ok:false,state:'unknown',error:'backend unavailable'};
   if(action==='start'){if(!row.computer_id)await backend.create({id:computerId,backend:'docker-isolated',cpus:Number(row.vcpus),memoryMb:Number(row.ram_mb),diskGb:Number(row.disk_gb),ownerCaptainId:captainId});await backend.start(computerId)}
   if(action==='sleep')await backend.stop(computerId);if(action==='snapshot')return{ok:true,state:'running',snapshot:(await backend.snapshot(computerId)).snapshot};
   if(action==='recreate')await backend.recreate(computerId);if(action==='destroy')await backend.destroy(computerId,{keepDisk:false});
   const state:AllocationState=action==='sleep'?'sleeping':action==='destroy'?'absent':'running';
   await this.deps.pool.query('UPDATE computer_allocations SET computer_id=$2,state=$3,updated_at=now() WHERE captain_id=$1',[captainId,computerId,state]);return{ok:true,state};
  }catch(err){await this.deps.pool.query(`UPDATE computer_allocations SET state='unknown',updated_at=now() WHERE captain_id=$1`,[captainId]);return{ok:false,state:'unknown',error:(err as Error).message}}
 }
}
