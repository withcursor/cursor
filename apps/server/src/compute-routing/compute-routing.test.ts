import { describe, expect, it } from 'vitest';
import { ComputeRoutingService, recreatePreservingData, workspaceTransport } from './index.js';
import type { ComputeDriver } from '@flotilla/core/compute/index';

function backend(): ComputeDriver & { calls: string[] } {
  const calls: string[] = [];
  const state = { id: '', backend: 'docker-isolated' as const, state: 'running' as const };
  return { calls,
    async capacity(){calls.push('capacity');return{cpus:4,memoryMb:8192,diskGb:40}},
    async create(spec){calls.push(`create:${spec.id}`);return{...state,id:spec.id,state:'created'}},
    async start(id){calls.push(`start:${id}`);return{...state,id}},
    async stop(id){calls.push(`stop:${id}`);return{...state,id,state:'stopped'}},
    async snapshot(){calls.push('snapshot');return{snapshot:'s1'}},
    async restore(id){calls.push(`restore:${id}`);return{...state,id}},
    async recreate(id){calls.push(`recreate:${id}`);return{...state,id}},
    async destroy(){calls.push('destroy');return{destroyed:true}},
    async transport(id){calls.push(`transport:${id}`);return{transport:`compute-exec://${id}`}},
    async cdpEndpoint(id){calls.push(`cdp:${id}`);return{endpoint:`ws://${id}:9222`}}
  };
}
describe('compute routing', () => {
  it('zero-impact off mode keeps legacy routing and never contacts isolated backends', async () => {
    const b=backend();const svc=new ComputeRoutingService({settings:async()=>null,backend:()=>b,legacyTransport:()=> 'machine-exec://legacy'});
    const out=await svc.decide({captainId:'cap',threadId:'thr'});
    expect(out).toMatchObject({created:false,transport:'machine-exec://legacy',route:{mode:'off',workspacePath:'/workspace'}});expect(b.calls).toEqual([]);
  });
  it('routes a captain and its crew into the same isolated computer with separate workspaces', async () => {
    const b=backend();const saved: string[][]=[];const svc=new ComputeRoutingService({settings:async(id)=>id==='cap'?{captain_id:'cap',mode:'isolated',computer_id:saved[0]?.[1]??null}:null,backend:()=>b,saveComputer:async(a,c)=>{saved.push([a,c])},legacyTransport:()=> 'legacy'});
    const cap=await svc.decide({captainId:'cap',threadId:'caprun'});const crew=await svc.decide({captainId:'caprun',threadId:'crew1',crewOf:'cap'});
    expect(cap.route.workspacePath).toBe('/home/agent/workspaces/cap/caprun');expect(crew.route.workspacePath).toBe('/home/agent/workspaces/cap/crew1');
    expect(cap.computerId).toBe(crew.computerId);expect(crew.cdpEndpoint).toBe('ws://cmp_cap:9222');expect(saved).toEqual([['cap','cmp_cap']]);
  });
  it('binds process transport to the thread workspace path', () => {
    const seen: string[]=[];const t=workspaceTransport({spawn:(_argv,opts)=>{seen.push(opts.cwd);return{stdout:(async function*(){})(),stderr:(async function*(){})(),exit:Promise.resolve({code:0,signal:null}),async signal(){}}}},'/home/agent/workspaces/cap/t');
    t.spawn(['sh'],{cwd:'/workspace',env:{}});expect(seen).toEqual(['/home/agent/workspaces/cap/t']);
  });
  it('treats recreate as preserving backend-owned data state', async () => {
    const b=backend();await expect(recreatePreservingData(b,'cmp')).resolves.toEqual({computerId:'cmp',dataPreserved:true});expect(b.calls).toEqual(['recreate:cmp']);
  });
});
