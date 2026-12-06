import React,{useEffect,useState} from 'react';
import {api,money} from './lib/api.js';
import {LiveBars,Monogram,OverviewRow} from './fleet.js';
import {CaptainFace,faceState} from './face.js';

export type NavFeature={path:string;nav?:string|null};
type NavLink={path:string;label:string};
type ShellThread={id:string;title:string;status:string;role?:string;crewOf?:string|null;spent?:{usd:number};updatedAt?:string;createdAt?:string};
type Captain={id:string;title:string;alias?:string|null;purpose?:string};
type Approval={id:string;threadId:string;kind:string;question:string};
type Pull={repo:string;number:number;title:string;state:string;threadId?:string|null;contextThreadIds?:string[]};

const primary:NavLink[]=[{path:'/threads',label:'Threads'},{path:'/needs-you',label:'Needs you'},{path:'/inbox',label:'Inbox'},{path:'/captains',label:'Captains'},{path:'/pulls',label:'Pull requests'},{path:'/issues',label:'Issues'}];
const workspace=['/projects','/environments','/automations','/skills','/rules','/mcp','/models','/drive','/previews'];
const settings:NavLink[]=[{path:'/connections',label:'Agents'},{path:'/settings/compute',label:'Compute'},{path:'/settings/security',label:'Security'},{path:'/settings/devices',label:'Devices'},{path:'/settings/cloud-credentials',label:'Cloud credentials'},{path:'/settings/notifications',label:'Notifications'},{path:'/settings/shortcuts',label:'Shortcuts'},{path:'/usage',label:'Usage'}];
const grouped=new Set(['/new',...primary.map(x=>x.path),...workspace,...settings.map(x=>x.path)]);

export function navGroups(features:NavFeature[]){
 const has=new Set(features.map(f=>f.path));
 const label=(path:string)=>features.find(f=>f.path===path)?.nav??path;
 return{
  primary:primary.filter(x=>x.path==='/threads'||has.has(x.path)),
  workspace:workspace.filter(p=>has.has(p)).map(path=>({path,label:label(path)})),
  settings:settings.filter(x=>has.has(x.path)),
  more:features.filter((f):f is {path:string;nav:string}=>!!f.nav&&!grouped.has(f.path)).map(f=>({path:f.path,label:f.nav})).filter((x,i,a)=>a.findIndex(y=>y.path===x.path)===i).sort((a,b)=>a.label.localeCompare(b.label)),
 };
}

function Link({link,current,count,needs=false}:{link:NavLink;current:string;count?:number;needs?:boolean}){
 const active=current===link.path||current.startsWith(`${link.path}/`)||(link.path==='/threads'&&(current===''||current.startsWith('/threads/')));
 return <a className='nav-link' href={`#${link.path}`} aria-current={active?'page':undefined}><span>{link.label}</span>{count!=null&&count>0&&<small className={needs?'needs-count':undefined}>{count}</small>}</a>;
}

function useFleet(){
 const[threads,setThreads]=useState<ShellThread[]>([]);const[captains,setCaptains]=useState<Captain[]>([]);const[approvals,setApprovals]=useState<Approval[]>([]);const[pulls,setPulls]=useState<Pull[]>([]);
 useEffect(()=>{
  const load=()=>{
   api('/threads').then(setThreads).catch(()=>{});
   api('/captains').then((x:{items:Captain[]})=>setCaptains(x.items)).catch(()=>{});
   api('/approvals?state=open').then(setApprovals).catch(()=>{});
   api('/pulls').then((x:{items:Pull[]})=>setPulls(x.items)).catch(()=>{});
  };
  load();const timer=setInterval(load,15_000);return()=>clearInterval(timer);
 },[]);
 return{threads,captains,approvals,pulls};
}

const activeThread=(t:ShellThread)=>!['idle','done','archived','failed','stopped'].includes(t.status);
const shortTime=(iso?:string)=>{if(!iso)return'';const mins=Math.max(0,Math.round((Date.now()-Date.parse(iso))/60000));return mins<1?'now':mins<60?`${mins}m`:`${Math.round(mins/60)}h`};

function CaptainNav({captains,threads,approvals,current}:{captains:Captain[];threads:ShellThread[];approvals:Approval[];current:string}){
 const crew=threads.filter(t=>t.role!=='captain');
 const orphan=crew.filter(t=>!t.crewOf||!captains.some(c=>c.id===t.crewOf));
 const row=(t:ShellThread,nested=false)=>{
  const id=`/threads/${t.id}`;const needs=approvals.some(a=>a.threadId===t.id);
  return <a className={`thread-link${nested?' nested':''}${needs?' needs':''}`} href={`#${id}`} aria-current={current===id?'page':undefined} key={t.id}>
   <span className='thread-copy'><span>{t.title}</span><small>{needs?'needs you':t.status}</small></span>{activeThread(t)?<LiveBars/>:<small>{shortTime(t.updatedAt??t.createdAt)}</small>}
  </a>;
 };
 return <>
  {captains.map(c=><div className='captain-block' key={c.id}>
   <a className='captain-link' href={`#/threads/${c.id}`} aria-current={current===`/threads/${c.id}`?'page':undefined}><CaptainFace seed={(c as any).photo?.libraryId??c.id} title={c.alias??c.title} state={faceState({crewStatuses:threads.filter(t=>t.crewOf===c.id).map(t=>t.status),hasOpenApproval:approvals.some(a=>a.threadId===c.id||threads.filter(t=>t.crewOf===c.id).some(t=>approvals.some(x=>x.threadId===t.id)))})} size={18}/><span className='captain-copy'><span>{c.alias??c.title}</span><small>{c.purpose??'captain'}</small></span>{approvals.some(a=>a.threadId===c.id)&&<i className='needs-mark' aria-label='needs you'/>}</a>
   <div className='thread-nest'>{crew.filter(t=>t.crewOf===c.id).slice(0,7).map(t=>row(t,true))}</div>
  </div>)}
  {orphan.length>0&&<><div className='nav-section'>Threads</div>{orphan.slice(0,8).map(t=>row(t))}</>}
  {captains.length===0&&orphan.length===0&&<p className='sidebar-empty'>No captains or threads yet.</p>}
 </>;
}

function OverviewPanel({threads,approvals,pulls}:{threads:ShellThread[];approvals:Approval[];pulls:Pull[]}){
 const active=threads.filter(t=>t.role!=='captain'&&activeThread(t)).slice(0,5);
 const openPulls=pulls.filter(p=>p.state==='open').slice(0,5);
 const spent=threads.reduce((n,t)=>n+(t.spent?.usd??0),0);
 return <aside className='overview-panel' aria-label='fleet overview'>
  <div className='overview-head'><h2>Overview</h2><small>live</small></div>
  <section><h3>Needs you <span>{approvals.length}</span></h3>{approvals.slice(0,5).map(a=><OverviewRow key={a.id} needs href={`#/threads/${a.threadId}`} title={a.question} meta={a.kind}/>)}{approvals.length===0&&<p className='overview-empty'>Nothing waiting.</p>}</section>
  <section><h3>In progress <span>{active.length}</span></h3>{active.map(t=><OverviewRow key={t.id} href={`#/threads/${t.id}`} title={t.title} meta={t.status}/>)}{active.length===0&&<p className='overview-empty'>No active threads.</p>}</section>
  <section><h3>Pull requests <span>{openPulls.length}</span></h3>{openPulls.map(p=><OverviewRow key={`${p.repo}-${p.number}`} href={`#/pull/${p.repo}/${p.number}`} title={p.title} meta={`${p.repo}#${p.number}`}/>)}{openPulls.length===0&&<p className='overview-empty'>No open pull requests.</p>}</section>
  <section className='budget-readout'><h3>Fleet budget</h3><b>{money(spent)}</b><small>recorded spend</small></section>
 </aside>;
}

export const Sidebar=React.memo(function Sidebar({features,current,fleet}:{features:NavFeature[];current:string;fleet:ReturnType<typeof useFleet>}){
 const g=navGroups(features);const inMore=g.more.some(x=>x.path===current);const mac=navigator.platform.toLowerCase().includes('mac');
 const openPalette=()=>dispatchEvent(new CustomEvent('flotilla:command-palette'));
 return <aside className='sidebar' aria-label='main navigation'>
  <div className='sidebar-scroll'>
   <a className='brand' href='#/threads'><img className='brand-mark' src='/brand/cursor-mark.svg' alt=''/><span className='brand-wordmark'>Cursor</span></a>
   <button type='button' className='command-button' onClick={openPalette}><span>Command or jump</span><kbd>{mac?'⌘K':'Ctrl K'}</kbd></button>
   <nav className='nav-list' aria-label='primary'>
    <a className='nav-link' href='#/new' aria-current={current==='/new'?'page':undefined}><span>New thread</span></a>
    {g.primary.map(x=><Link key={x.path} link={x} current={current} count={x.path==='/needs-you'?fleet.approvals.length:undefined} needs={x.path==='/needs-you'}/>)}
   </nav>
   <div className='nav-section'>Captains</div>
   <CaptainNav captains={fleet.captains} threads={fleet.threads} approvals={fleet.approvals} current={current}/>
   {g.workspace.length>0&&<details open={g.workspace.some(x=>current.startsWith(x.path))||undefined}><summary className='nav-section'>Workspace</summary>{g.workspace.map(x=><Link key={x.path} link={x} current={current}/>)}</details>}
   {g.settings.length>0&&<details open={current.startsWith('/settings')||current==='/usage'||undefined}><summary className='nav-section'>Settings</summary>{g.settings.map(x=><Link key={x.path} link={x} current={current}/>)}</details>}
   {g.more.length>0&&<details open={inMore||undefined}><summary className='nav-section'>More</summary>{g.more.map(x=><Link key={x.path} link={x} current={current}/>)}</details>}
  </div>
  <div className='sidebar-bottom'><span className='presence-dot'/>local fleet</div>
 </aside>;
});

export function Shell({features,current,children}:{features:NavFeature[];current:string;children:React.ReactNode}){
 const fleet=useFleet();const overview=current===''||current==='/threads'||current.startsWith('/threads/');
 return <div className={`app${overview?' with-overview':''}`}><Sidebar features={features} current={current} fleet={fleet}/><div className='content'>{children}</div>{overview&&<OverviewPanel threads={fleet.threads} approvals={fleet.approvals} pulls={fleet.pulls}/>}</div>;
}
