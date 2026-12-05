import React,{useEffect,useMemo,useState} from 'react';
import {api} from '../../lib/api.js';
import {ModelPicker,pickerEngine,type PickerItem} from '../model-picker/index.js';
import {Monogram} from '../../fleet.js';

type P={id:string;name:string};
export type MachineOption={kind:string;id:string;label:string;platform?:string;status?:string};
export const threadDeviceId=(machine:MachineOption|undefined)=>machine?.kind==='device'?machine.id:null;
type AgentGroup={id:string;adapter:string;connectionId:string;connection:string;items:PickerItem[]};
const groups=(items:PickerItem[])=>{
 const out=new Map<string,AgentGroup>();
 for(const item of items){
  const id=`${item.adapter}:${item.connectionId}`;
  const connection=item.tooltip.split(' via ').at(-1)||item.connectionId;
  if(!out.has(id))out.set(id,{id,adapter:item.adapter,connectionId:item.connectionId,connection,items:[]});
  out.get(id)!.items.push(item);
 }
 return [...out.values()];
};

function New(){
 const[projects,setProjects]=useState<P[]>([]);const[projectId,setProject]=useState('');const[title,setTitle]=useState('');const[brief,setBrief]=useState('');const[budget,setBudget]=useState('0.05');const[models,setModels]=useState<PickerItem[]>([]);const[agentId,setAgentId]=useState('');const[modelKey,setModelKey]=useState('');const[machines,setMachines]=useState<MachineOption[]>([]);const[machineId,setMachineId]=useState('');const[machineUnavailable,setMachineUnavailable]=useState(false);
 useEffect(()=>{api('/projects').then((x:P[])=>setProjects(x)).catch(()=>{});api('/models/picker').then((r:{items:PickerItem[]})=>{setModels(r.items);const first=groups(r.items)[0];setAgentId(first?.id??'');setModelKey(first?.items[0]?.key??'')}).catch(()=>{});api('/devices/machine-picker').then((r:{items:MachineOption[]})=>{setMachines(r.items);setMachineId(r.items[0]?.id??'')}).catch(()=>setMachineUnavailable(true))},[]);
 const agents=useMemo(()=>groups(models),[models]);const agent=agents.find(a=>a.id===agentId)??agents[0];const agentModels=agent?.items??[];
 const chooseAgent=(a:AgentGroup)=>{setAgentId(a.id);setModelKey(a.items[0]?.key??'')};
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();
  const selected= models.find(m=>m.key===modelKey)??agentModels[0];
  const machine=machines.find(m=>m.id===machineId);
  const t=await api('/threads',{method:'POST',body:JSON.stringify({projectId:projectId||null,deviceId:threadDeviceId(machine),title:title.trim()||brief.split('\n')[0].slice(0,80)||'New thread',prompt:brief,engine:pickerEngine(selected??{adapter:'fake',model:null,connectionId:'free'} as never),maxUsd:budget?Math.round(Number(budget)*1e6):null})});
  location.hash=`#/threads/${t.id}`;
 };
 return <main className='new-thread-page crt'>
  <form className='new-thread-shell' onSubmit={e=>void submit(e)}>
   <div className='new-thread-context'><span>New thread</span><select aria-label='project' value={projectId} onChange={e=>setProject(e.target.value)}><option value=''>No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><select aria-label='environment' value={machineId} onChange={e=>setMachineId(e.target.value)}>{machines.map(m=><option key={m.id} value={m.id}>{m.label}{m.status?` · ${m.status}`:''}</option>)}</select><input aria-label='title' placeholder='Thread title' value={title} onChange={e=>setTitle(e.target.value)}/></div>
   {machineUnavailable&&<p className='muted'>Environment picker unavailable; the server default will be used.</p>}
   <h1>what should the fleet do?</h1>
   <textarea aria-label='brief' placeholder='Describe the outcome, constraints, and what done means.' value={brief} onChange={e=>setBrief(e.target.value)}/>
   <div className='picker-grid'>
    <section><h2>Agent</h2><div className='agent-picker' role='radiogroup' aria-label='agent picker'>{agents.map(a=><button type='button' role='radio' aria-checked={agent?.id===a.id} key={a.id} onClick={()=>chooseAgent(a)}><Monogram name={a.adapter}/><span><b>{a.adapter}</b><small>{a.connection}</small></span></button>)}</div></section>
    <section><h2>Model</h2><ModelPicker items={agentModels} value={modelKey} onSelect={i=>setModelKey(i.key)}/>{agentModels.length===0&&<p className='muted'>No models are exposed for this agent.</p>}</section>
   </div>
   <div className='launch-row'><label>hard cap <input aria-label='budget' inputMode='decimal' value={budget} onChange={e=>setBudget(e.target.value)}/></label><span className='cap-note'>USD</span><button>Create</button></div>
  </form>
 </main>;
}
export default {path:'/new',element:<New/>,nav:'New thread'}
