import { describe, expect, it } from 'vitest';
import { MachineComputeAdapter, resolveComputeDriver, routeIsolatedThread } from './index.js';
import type { ComputeDriver } from '@flotilla/core/compute/index';
import { DockerMachineDriver } from '../machines/dockerDriver.js';

const legacy = { stop: async () => ({id:'x',backend:'docker' as const,state:'stopped' as const}), transport: async () => ({transport:'legacy'}), destroy: async () => ({destroyed:true}), capacity: async()=>({cpus:1,memoryMb:1,diskGb:1}), create: async()=>{throw new Error('no')}, start: async()=>{throw new Error('no')}, snapshot: async()=>{throw new Error('no')}, restore: async()=>{throw new Error('no')}, recreate: async()=>{throw new Error('no')}, cdpEndpoint: async()=>{throw new Error('no')} } satisfies ComputeDriver;

describe('compute driver resolver', () => {
  it('defaults off with no host helper/backend contact', () => {
    expect(resolveComputeDriver({} as never, {}, legacy)).toBe(legacy);
    expect(resolveComputeDriver({FLOTILLA_COMPUTE_ISOLATION:'0'} as never, {}, legacy)).toBe(legacy);
  });
  it('fails closed for missing backends and routes isolated workspaces by type', () => {
    expect(() => resolveComputeDriver({FLOTILLA_COMPUTE_ISOLATION:'1',FLOTILLA_COMPUTE_BACKEND:'lima'} as never, {}, legacy)).toThrow('backend');
    expect(routeIsolatedThread({captainId:'cap',threadId:'t',mode:'isolated',computerId:'c'})).toMatchObject({workspacePath:'/home/agent/workspaces/cap/t'});
  });
  it('machine adapter exposes stop/destroy/transport while unsupported verbs are typed errors', async () => {
    const calls:string[]=[]; const adapter=new MachineComputeAdapter({transport(){calls.push('transport');return {} as never},async stop(){calls.push('stop')},async remove(){calls.push('remove')}});
    await adapter.stop('c'); await adapter.destroy('c'); await adapter.transport('c');
    expect(calls).toEqual(['stop','remove','transport']); await expect(adapter.create({} as never)).rejects.toMatchObject({kind:'verb-unimplemented'});
  });
  it('default dockerode thread create options remain byte-identical in the covered fields', async () => {
    let created: Record<string, unknown> | undefined;
    const container={id:'c1',start:async()=>undefined};
    const network={id:'net1',inspect:async()=>({Containers:{}}),connect:async()=>undefined};
    const docker={listContainers:async()=>[],createVolume:async(..._args:unknown[])=>({}),listNetworks:async()=>[{Id:'net1'}],createNetwork:async(..._args:unknown[])=>network,getNetwork:()=>network,createContainer:async(o:Record<string,unknown>)=>{created=o;return container},getContainer:()=>container} as never;
    await new DockerMachineDriver(docker).startThreadContainer({threadId:'t',code:'abc',image:'img',cpus:2,memMb:4096,env:{A:'b'}});
    expect(created).toMatchObject({name:'flt-abc',Image:'img',User:'node',Cmd:['sleep','infinity'],WorkingDir:'/workspace',Labels:{'flotilla.thread':'t'},HostConfig:{Init:true,CapDrop:['ALL'],SecurityOpt:['no-new-privileges'],Privileged:false,PidsLimit:256,Memory:4096*1024*1024,MemorySwap:4096*1024*1024,NanoCpus:2000000000,NetworkMode:'net1'}});
  });
});
