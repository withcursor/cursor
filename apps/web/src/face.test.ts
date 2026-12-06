import {describe,expect,it} from 'vitest';
import {faceAria,faceIdentity,faceState} from './face.js';
import {currentAction,describeEvent,runActive,stepCount} from './features/thread-composer/thread-composer.js';

describe('captain face system',()=>{
 it('identity is deterministic and varied',()=>{
  expect(faceIdentity('cap-a')).toEqual(faceIdentity('cap-a'));
  const a=faceIdentity('captain-compass'),b=faceIdentity('captain-anchor');
  expect(a.shape!==b.shape||a.eyeGap!==b.eyeGap||a.shade!==b.shade).toBe(true);
  expect(a.eyeGap).toBeGreaterThanOrEqual(4.6);
 });
 it('state mapping priority: needs > working > failed > done > idle > calm',()=>{
  expect(faceState({})).toBe('calm');
  expect(faceState({captainStatus:'running'})).toBe('working');
  expect(faceState({crewStatuses:['waiting']})).toBe('needs');
  expect(faceState({captainStatus:'running',hasOpenApproval:true})).toBe('needs');
  expect(faceState({captainStatus:'failed'})).toBe('failed');
  expect(faceState({captainStatus:'done'})).toBe('done');
  expect(faceState({captainStatus:'idle'})).toBe('idle');
  expect(faceState({captainStatus:'running',crewStatuses:['failed']})).toBe('working');
 });
 it('aria labels name the captain and state',()=>{
  expect(faceAria('Web captain','working')).toBe('Web captain is working');
  expect(faceAria('Web captain','needs')).toBe('Web captain needs you');
 });
 it('readable action labels use payload data, never invent',()=>{
  expect(describeEvent({seq:1,kind:'agent.tool_call',payload:{name:'bash',input:{command:'pnpm test'}}})).toBe('run pnpm test');
  expect(describeEvent({seq:1,kind:'agent.tool_call',payload:{name:'edit',input:{path:'src/a.ts'}}})).toBe('edit src/a.ts');
  expect(describeEvent({seq:1,kind:'agent.tool_call',payload:{name:'grep',query:'foo'}})).toBe('search foo');
  expect(describeEvent({seq:1,kind:'agent.tool_call',payload:{name:'custom_x'}})).toBe('use custom_x');
  expect(describeEvent({seq:1,kind:'run.ended',payload:{state:'completed'}})).toBe('Run ended · completed');
  expect(describeEvent({seq:1,kind:'approval.requested',payload:{}})).toBe('Approval requested');
  expect(describeEvent({seq:1,kind:'some.unknown',payload:{}})).toBe('some unknown');
 });
 it('run activity, current action and step count derive from events',()=>{
  const evs=[
   {seq:1,kind:'run.started',payload:{}},
   {seq:2,kind:'agent.tool_call',payload:{name:'bash',input:{command:'ls'}}},
   {seq:3,kind:'agent.tool_call',payload:{name:'read',input:{path:'x.ts'}}},
  ];
  expect(runActive(evs)).toBe(true);
  expect(stepCount(evs)).toBe(2);
  expect(currentAction(evs)).toBe('read x.ts');
  expect(runActive([...evs,{seq:4,kind:'run.ended',payload:{state:'completed'}}])).toBe(false);
  expect(currentAction([...evs,{seq:4,kind:'run.ended',payload:{state:'completed'}}])).toBe(null);
 });
});
