import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {api,money} from './lib/api.js';
import {bootstrapCsrf,loginErrorMessage,Setup,useAuthMode} from './auth.js';
import {FirstRunEmpty,showFirstRun} from './first-run.js';
import './style.css';
import {Shell} from './shell.js';
import {ContextChip,CostInstrument,LiveBars,Monogram} from './fleet.js';
import {CaptainFace,faceState} from './face.js';
import {applyAppearanceToDocument,storedAppearance} from './features/ui-viewers/model.js';
import {CommandPalette,ThreadComposer} from './features/thread-composer/index.js';
import {prSidebarStatus,type Pull} from './features/pr-page/index.js';
import {ThreadDrivePane} from './features/drive-core/index.js';
import {HeldMessages} from './features/wake-settings/index.js';
import {ThreadMachine} from './features/device-placement/index.js';

const features=Object.entries(import.meta.glob('./features/*/index.tsx',{eager:true}) as Record<string,{default?:{path:string;element:React.ReactNode;nav?:string}}>).map(([,m])=>m.default).filter((x):x is {path:string;element:React.ReactNode;nav?:string}=>!!x);
type Thread={id:string;code?:string;title:string;status:string;role?:string;crewOf?:string|null;branch?:string|null;projectId?:string|null;prs?:{repo:string;number:number;owned?:boolean}[];spent:{usd:number};budget?:{maxUsd?:number|null};engine?:{connectionId?:string|null;adapter?:string;model?:string|null}};
type PullRow=Pull&{threadId:string|null;contextThreadIds?:string[]};
type Ev={seq:number;kind:string;payload:any};

const bytes=(x:string)=>Uint8Array.from(atob(x.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const b64=(x:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

function Login(){
 const mode=useAuthMode();const[email,setEmail]=useState('');const[password,setPassword]=useState('');const[step,setStep]=useState<any>(null);const[code,setCode]=useState('');const[error,setError]=useState('');
 useEffect(()=>{if(mode==='local')location.hash='#/threads'},[mode]);
 if(mode!=='setup-token')return <main className='center'/>;
 const done=(r:any)=>{sessionStorage.setItem('csrf',r.csrfToken);const next=sessionStorage.getItem('postLoginHash');sessionStorage.removeItem('postLoginHash');location.hash=next??'#/threads'};
 const finish=async(kind:string,body:any)=>{try{done(await api(`/two-step/challenges/${step.challengeId}/${kind}`,{method:'POST',body:JSON.stringify(body)}))}catch(e){setError(e instanceof Error?e.message:String(e))}};
 if(step)return <main className='center'><section className='card'><h1>Second step</h1><p className='muted'>Choose one of: {step.methods.join(', ')}</p>{error&&<p role='alert'>{error}</p>}{step.methods.includes('totp')&&<form onSubmit={e=>{e.preventDefault();void finish('totp',{code})}}><input aria-label='authenticator code' inputMode='numeric' autoComplete='one-time-code' placeholder='Authenticator code' value={code} onChange={e=>setCode(e.target.value)}/><button>Use authenticator app</button></form>}{step.methods.includes('recovery-code')&&<form onSubmit={e=>{e.preventDefault();void finish('recovery',{code})}}><input aria-label='recovery code' placeholder='Recovery code' value={code} onChange={e=>setCode(e.target.value)}/><button>Use recovery code</button></form>}{step.methods.includes('passkey')&&<button onClick={async()=>{try{const cred=await navigator.credentials.get({publicKey:{challenge:bytes(step.challenge),rpId:location.hostname,timeout:60_000,userVerification:'preferred'}}) as any;await finish('passkey',{credentialId:cred.rawId?b64(cred.rawId):cred.id,authenticatorData:b64(cred.response.authenticatorData),clientDataJSON:b64(cred.response.clientDataJSON),signature:b64(cred.response.signature)})}catch(e){setError(e instanceof Error?e.message:String(e))}}}>Use passkey</button>}</section></main>;
 return <main className='center'><form className='card' onSubmit={async e=>{e.preventDefault();setError('');try{const r=await api('/auth/login',{method:'POST',body:JSON.stringify({email,password})});if(r.twoStepRequired)setStep(r);else done(r)}catch(e){const msg=e instanceof Error?e.message:String(e);setError(loginErrorMessage(msg,mode))}}}><h1>Sign in to Cursor</h1>{error&&<p role='alert'>{error}</p>}<input aria-label='email' type='email' autoComplete='username' placeholder='Email' value={email} onChange={e=>setEmail(e.target.value)}/><input aria-label='password' type='password' autoComplete='current-password' placeholder='Password' value={password} onChange={e=>setPassword(e.target.value)}/><button>Log in</button></form></main>;
}

function Threads(){
 const[rows,setRows]=useState<Thread[]|null>(null);const[pulls,setPulls]=useState<PullRow[]>([]);const[machines,setMachines]=useState<any[]>([]);const[connections,setConnections]=useState<any[]>([]);const[focus,setFocus]=useState(0);const[captainPhotos,setCaptainPhotos]=useState<Record<string,string>>({});
 const loadConnections=()=>api('/connections').then(x=>setConnections(x.items)).catch(()=>{});
 useEffect(()=>{api('/threads').then(setRows).catch(()=>setRows([]));api('/pulls').then(x=>setPulls(x.items)).catch(()=>{});api('/device-runs').then(x=>setMachines(x.items)).catch(()=>{});api('/captains').then((x:{items:{id:string;photo?:{kind:string;libraryId?:string}}[]})=>setCaptainPhotos(Object.fromEntries(x.items.map(c=>[c.id,c.photo?.libraryId??c.id])))).catch(()=>{});void loadConnections()},[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]')||!rows?.length)return;if(e.key==='j'){e.preventDefault();setFocus(x=>Math.min(rows.length-1,x+1))}else if(e.key==='k'){e.preventDefault();setFocus(x=>Math.max(0,x-1))}else if(e.key==='enter'){e.preventDefault();location.hash=`#/threads/${rows[Math.min(focus,rows.length-1)].id}`}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key)},[rows,focus]);
 const empty=rows?.length===0;const work=(rows??[]).filter(t=>(t as any).role!=='captain');
 return <main className='workspace-list'><div className='page-head'><div><h1>Captain workspace</h1><p className='muted'>Threads, captains, cost, and review state in one place.</p></div>{rows?.length?<a className='button primary' href='#/new'>New thread</a>:null}</div>
  {empty&&showFirstRun(0,connections)?<FirstRunEmpty connections={connections} onCheck={()=>void loadConnections()}/>:empty?<div className='empty'><p>No threads yet. Give an agent a task and it shows up here.</p><a className='button primary' href='#/new'>Start a thread</a></div>:<div className='workspace-table'>
   {(rows??[]).map(t=>{const pull=pulls.find(p=>p.threadId===t.id||p.contextThreadIds?.includes(t.id));const active=!['idle','done','archived','failed','stopped'].includes(t.status);const rowIndex=(rows??[]).indexOf(t);return <a className={`workspace-row${rowIndex===focus?' keyboard-focus':''}`} href={`#/threads/${t.id}`} key={t.id}>
    {(t as any).role==='captain'?<CaptainFace seed={captainPhotos[t.id]??t.id} title={t.title} state={faceState({captainStatus:t.status,crewStatuses:[],hasOpenApproval:false})} size={20} live={active}/>:<Monogram name={t.title}/>}
    <span className='workspace-title'><span>{t.title}</span><small>{t.code??t.id} · {(t as any).role==='captain'?'captain':t.status}{pull?` · ${prSidebarStatus(t.status,pull)}`:''}</small></span>
    <span className='workspace-machine'><ThreadMachine placement={machines.find(m=>m.threadId===t.id)??{deviceName:null}}/></span>
    <span className='workspace-cost'>{active&&<LiveBars/>}{money(t.spent?.usd)}</span>
   </a>})}
  </div>}
  {!empty&&work.length===0&&<div className='empty'><p>No crew threads yet. Select a captain or start a thread.</p><a className='button primary' href='#/new'>Start a thread</a></div>}
 </main>;
}

function DiffPatch({patch}:{patch:string}){
 if(!patch.trim())return <div className='review-empty'>The branch has no line differences yet.</div>;
 return <pre className='diff-patch' aria-label='pull request diff'>{patch.split('\n').map((line,i)=>{
  const cls=line.startsWith('diff --git')?'file':line.startsWith('@@')?'hunk':line.startsWith('+')&&!line.startsWith('+++')?'add':line.startsWith('-')&&!line.startsWith('---')?'del':'';
  return <span key={i} className={cls}>{line}</span>;
 })}</pre>;
}

function ReviewPane({thread}:{thread:Thread|null}){
 const[diff,setDiff]=useState<{branch:string;base:string;patch:string}|null>(null);const[diffState,setDiffState]=useState<'idle'|'loading'|'ready'|'empty'>('idle');const[pull,setPull]=useState<PullRow|null>(null);
 useEffect(()=>{setDiff(null);setPull(null);if(!thread?.branch){setDiffState('empty');return}setDiffState('loading');api(`/threads/${thread.id}/diff`).then(x=>{setDiff(x);setDiffState('ready')}).catch(()=>setDiffState('empty'))},[thread?.id,thread?.branch]);
 useEffect(()=>{const ref=thread?.prs?.[0];if(!ref)return;api('/pulls').then((x:{items:PullRow[]})=>setPull(x.items.find(p=>p.repo===ref.repo&&p.number===ref.number)??null)).catch(()=>{})},[thread?.id,thread?.prs]);
 const ref=thread?.prs?.[0];
 const meaningful=Boolean(ref)||Boolean(diff?.patch.trim());
 if(diffState==='idle'||(diffState==='empty'&&!ref)||(diffState==='ready'&&!meaningful))return null;
 return <aside className='review-pane' aria-label='review workspace'>
  <div className='review-head'><div><h2>{pull?pull.title:'Review'}</h2><small>{pull?`${pull.repo}#${pull.number} · ${pull.checksState}`:thread?.branch?`${diff?.base??'base'} → ${thread.branch}`:'no review target'}</small></div>{pull&&<a className='button' href={`#/pull/${pull.repo}/${pull.number}`}>Open PR</a>}</div>
  {diffState==='loading'&&<div className='review-empty'>Loading branch diff…</div>}
  {diffState==='empty'&&<div className='review-empty'>{ref?'Pull request metadata is linked, but no branch diff is available yet.':'No branch diff or pull request yet. Work artifacts appear here when the agent publishes them.'}</div>}
  {diff&&<DiffPatch patch={diff.patch}/>}
  <details className='drive-drawer'><summary>Drive</summary><ThreadDrivePane/></details>
 </aside>;
}

function ThreadView({id}:{id:string}){
 const[thread,setThread]=useState<Thread|null>(null);const[events,setEvents]=useState<Ev[]>([]);const[deviceRun,setDeviceRun]=useState(false);const[captain,setCaptain]=useState<{id:string;title:string;alias?:string|null;photo?:{kind:string;libraryId?:string}}|null>(null);
 useEffect(()=>{
  api(`/threads/${id}`).then(setThread);api(`/threads/${id}/messages`).then(setEvents);api('/device-runs').then((x:{items:{threadId:string;deviceId?:string|null}[]})=>setDeviceRun(Boolean(x.items.find(r=>r.threadId===id)?.deviceId))).catch(()=>setDeviceRun(false));
  api('/captains').then((x:{items:{id:string;title:string;alias?:string|null;photo?:{kind:string;libraryId?:string}}[]})=>setCaptain(x.items.find(c=>c.id===id)??null)).catch(()=>null);
  const es=new EventSource(`/api/v1/threads/${id}/stream`);
  const add=(m:MessageEvent)=>{const e=JSON.parse(m.data);setEvents(x=>x.some(y=>y.seq===e.seq)?x:[...x,e])};
  es.onmessage=add;
  for(const k of ['thread.created','thread.status','run.started','run.ended','agent.message','agent.delta','agent.tool_call','agent.tool_result','agent.subagent','user.message','control.interrupt','control.stop','cost.entry','budget.warning','budget.exceeded','approval.requested','approval.resolved','kernel.denied'])es.addEventListener(k,add);
  return()=>es.close();
 },[id]);
 useEffect(()=>{
  if(!thread?.crewOf)return;
  api('/captains').then((x:{items:{id:string;title:string;alias?:string|null;photo?:{kind:string;libraryId?:string}}[]})=>setCaptain(x.items.find(c=>c.id===thread.crewOf)??null)).catch(()=>null);
 },[thread?.crewOf]);
 const active=!thread||!['idle','done','archived','failed','stopped'].includes(thread.status);
 const isCaptainThread=thread?.role==='captain'||(captain&&thread?.id===captain.id);
 const presence=captain?{seed:captain.photo?.libraryId??captain.id,title:captain.alias??captain.title,state:faceState({captainStatus:isCaptainThread?thread?.status:undefined,crewStatuses:isCaptainThread?[]:[thread?.status??''],hasOpenApproval:false})}:null;
 const face=captain?<CaptainFace seed={presence!.seed} title={presence!.title} state={presence!.state} size={22}/>:null;
 return <main className='thread-page'>
  <header className='thread-topbar'><a href='#/threads' aria-label='Back to threads'>←</a>{face}<h1>{thread?.title??'Thread'}</h1><CostInstrument spent={thread?.spent?.usd} cap={thread?.budget?.maxUsd??null}/>{thread?.engine?.model&&<ContextChip label='model' value={thread.engine.model}/>}<b>{thread?.engine?.connectionId==='devin'?'soft cap':'cap'}</b></header>
  <div className='context-strip'>{thread?.code&&<ContextChip label='thread' value={thread.code}/>}{thread?.projectId&&<ContextChip label='project' value={thread.projectId}/>}{thread?.branch&&<ContextChip label='branch' value={thread.branch}/>}</div>
  <div className='thread-layout'>
   <div className='thread-conversation'><HeldMessages threadId={id}/><ThreadComposer threadId={id} events={events} deviceRun={deviceRun} presence={presence}/></div>
   <ReviewPane thread={thread}/>
  </div>
 </main>;
}

function SeaBackdrop(){return <div className='sea' aria-hidden='true'><i className='sea-light'/><i className='sea-scan'/><i className='sea-halftone'/><i className='sea-grain'/><i className='sea-signal'/><i className='sea-vignette'/></div>}

function App(){
 const[route,setRoute]=useState(location.hash);
 useEffect(()=>{void bootstrapCsrf()},[]);
 useEffect(()=>{const f=()=>setRoute(location.hash);addEventListener('hashchange',f);return()=>removeEventListener('hashchange',f)},[]);
 useEffect(()=>{let pendingG=false;let timer=0;const key=(e:KeyboardEvent)=>{const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]'))return;const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='n'){e.preventDefault();location.hash='#/new';return}if(e.key.toLowerCase()==='g'&&!mod){pendingG=true;clearTimeout(timer);timer=window.setTimeout(()=>pendingG=false,900);return}if(pendingG){const dest=({t:'#/threads',n:'#/needs-you',i:'#/inbox',c:'#/captains',p:'#/pulls',s:'#/issues'} as Record<string,string|undefined>)[e.key.toLowerCase()];if(dest){e.preventDefault();location.hash=dest}pendingG=false;clearTimeout(timer)}};addEventListener('keydown',key);return()=>{removeEventListener('keydown',key);clearTimeout(timer)}},[]);
 const path=route.slice(1).split('?')[0];
 const match=(pattern:string)=>{const a=pattern.split('/'),b=path.split('/');return a.length===b.length&&a.every((x,i)=>x.startsWith(':')||x===b[i])};
 const feature=features.find(f=>match(f.path)||(f.path==='/pull'&&path.startsWith('/pull/')));
 const page=feature?React.cloneElement(feature.element as React.ReactElement,{key:route}):route.startsWith('#/threads/')?<ThreadView key={route} id={route.split('/')[2]}/>:route==='#/login'?<Login/>:path==='/setup'?<Setup/>:<Threads/>;
 const bare=route==='#/login'||path==='/setup';
 return <><SeaBackdrop/>{bare?page:<Shell features={features} current={path}>{page}</Shell>}<CommandPalette/></>;
}

applyAppearanceToDocument(storedAppearance(),document);
createRoot(document.getElementById('root')!).render(<App/>);
