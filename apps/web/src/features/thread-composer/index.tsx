import {promptDialog,toast} from '../../ui-feedback.js';
import React,{useEffect,useRef,useState} from 'react';import {api} from '../../lib/api.js';
import {currentAction,deepLinkPrompt,describeEvent,fold,keyAction,loadKeymap,mentionQuery,quote,runActive,saveKeymap,sections,stepCount,type ComposerKeymap,type Ev,type ThreadSection} from './thread-composer.js';
import {CaptainFace,type FaceState} from '../../face.js';
import {keyEventAction,loadShortcuts} from '../keyboard-shortcuts/model.js';
import './thread-composer.css';
import {InlineVisuals} from '../thread-media/index.js';
import {ContextMeter,QueuePanel,SentMessage} from './queue.js';import {versionGroups} from './queue-model.js';import {resolvePullQuery,type Pull} from '../pr-page/index.js';
import {forkSlash,openThreadTab,PassageForkActions,type ForkKind} from '../forks/index.js';
import {acceptDueDictation,DictationButton,insertDictation,undoDictation,type DictationInsertion} from '../dictation/index.js';
type Ref={id:string;code:string;title:string};type Attachment={fileId:string;name:string};
type Card={id:string;title:string;kind?:string;options?:{id:string;label:string}[];inline:null|{kind:'env';name:string}|{kind:'desktop';url:string}|{kind:'feedback';title:string;body:string}};
const text=(e:Ev)=>typeof e.payload==='string'?e.payload:e.payload?.text??e.payload?.delta??JSON.stringify(e.payload);
const lookup=(q:string)=>api(`/thread-lookup?q=${encodeURIComponent(q)}`).then((r:{items:Ref[]})=>r.items).catch(()=>[] as Ref[]);

/** The file id exists before the bytes are up, so a message can be sent while `done` is still pending (CAPY-467). */
async function upload(f:File):Promise<Attachment&{done:Promise<void>}>{
 const g=await api('/files',{method:'POST',body:JSON.stringify({name:f.name,contentType:f.type||'application/octet-stream',size:f.size})});
 const done=fetch(new URL(g.uploadUrl,location.href).pathname+new URL(g.uploadUrl,location.href).search,{method:'PUT',headers:g.headers,body:f}).then(r=>{if(!r.ok)throw new Error(String(r.status))});
 return {fileId:g.fileId,name:f.name,done};
}

export function CommandPalette(){
 const[open,setOpen]=useState(false);const[q,setQ]=useState('');const[hits,setHits]=useState<Ref[]>([]);const[prHit,setPrHit]=useState<string|null>(null);
 useEffect(()=>{const open=()=>setOpen(true);const k=(e:KeyboardEvent)=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){setOpen(false);return}const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]'))return;const mac=navigator.platform.toLowerCase().includes('mac');if(keyEventAction(loadShortcuts(localStorage),e.key,{ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,meta:e.metaKey},mac)==='commandMenu'){e.preventDefault();setOpen(o=>!o)}};addEventListener('keydown',k);addEventListener('flotilla:command-palette',open);return()=>{removeEventListener('keydown',k);removeEventListener('flotilla:command-palette',open)}},[]);
 useEffect(()=>{if(open&&q){void lookup(q).then(setHits);void api('/pulls').then((x:{items:Pull[]})=>setPrHit(resolvePullQuery(q,x.items))).catch(()=>setPrHit(null))}else{setHits([]);setPrHit(null)}},[open,q]);
 if(!open)return null;
 const go=(t:Ref)=>{location.hash=`#/threads/${t.id}`;setOpen(false);setQ('')};
 return <dialog open className='card palette' aria-label='command palette'><input autoFocus aria-label='go to thread' value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&prHit){location.hash=`#${prHit}`;setOpen(false);setQ('')}else if(e.key==='Enter'&&hits[0])go(hits[0])}}/>{prHit&&<button onClick={()=>{location.hash=`#${prHit}`;setOpen(false);setQ('')}}>{prHit}</button>}{hits.map(t=><button key={t.id} onClick={()=>go(t)}>{t.code} {t.title}</button>)}</dialog>;
}

function Composer({value,setValue,onSend,threadId,attach=true,onUploaded}:{value:string;setValue:(v:string)=>void;onSend:(text:string,files:Attachment[],mode:'queue'|'interrupt')=>Promise<void>;threadId?:string;attach?:boolean;onUploaded?:()=>void}){
 const[keymap,setKeymap]=useState<ComposerKeymap>(()=>loadKeymap(localStorage));const[files,setFiles]=useState<Attachment[]>([]);const[hits,setHits]=useState<Ref[]>([]);const[uploading,setUploading]=useState(0);const[dictation,setDictation]=useState<DictationInsertion|null>(null);const ta=useRef<HTMLTextAreaElement>(null);const valueRef=useRef(value);valueRef.current=value;
 useEffect(()=>{if(!dictation)return;const wait=Math.max(0,dictation.createdAt+10*60*1000-Date.now());const t=setTimeout(()=>setDictation(d=>d?acceptDueDictation(d,Date.now()):d),wait);return()=>clearTimeout(t)},[dictation]);
 const dictated=(text:string)=>{const caret=ta.current?.selectionStart??value.length;const x=insertDictation(valueRef.current,caret,text,Date.now());setValue(x.value);setDictation(x.insertion)};
 const undoDictated=()=>{if(!dictation)return;const x=undoDictation(value,dictation,Date.now());setValue(x.value);setDictation(x.undone?null:x.insertion)};
 const send=async(mode:'queue'|'interrupt'='queue')=>{if(uploading||!value.trim()&&!files.length)return;await onSend(value,files,mode);setValue('');setFiles([])};
 const changed=(v:string,caret:number)=>{setValue(v);const m=mentionQuery(v,caret);if(m)void lookup(m).then(setHits);else setHits([])};
 const mention=(t:Ref)=>{const c=ta.current?.selectionStart??value.length;const head=value.slice(0,c).replace(/@[\w-]*$/,`@${t.code} `);setValue(head+value.slice(c));setHits([])};
 return <form className='composer' onSubmit={e=>{e.preventDefault();void send()}}>
  <textarea ref={ta} aria-label='message' placeholder='Ask for changes, @ mention threads, or / run a command' value={value} onChange={e=>changed(e.target.value,e.target.selectionStart)} onKeyDown={e=>{const a=keyAction(keymap,e);if(!a)return;e.preventDefault();if(a==='send')void send();else{const t=e.currentTarget,s=t.selectionStart;setValue(value.slice(0,s)+'\n'+value.slice(t.selectionEnd));requestAnimationFrame(()=>t.setSelectionRange(s+1,s+1))}}}/>
  {hits.map(t=><button type='button' key={t.id} onClick={()=>mention(t)}>@{t.code} {t.title}</button>)}
  {files.map(f=><small key={f.fileId}>{f.name}</small>)}
  <DictationButton insert={dictated}/>
  {dictation&&!dictation.accepted&&<button type='button' onClick={undoDictated}>Undo dictation</button>}
  {attach&&<input type='file' multiple aria-label='attach' onChange={e=>{const l=[...(e.target.files??[])];e.target.value='';setUploading(n=>n+l.length);for(const file of l)void upload(file).then(x=>{setFiles(f=>[...f,{fileId:x.fileId,name:x.name}]);void x.done.catch(()=>setFiles(f=>f.filter(y=>y.fileId!==x.fileId))).finally(()=>onUploaded?.())}).catch(()=>{}).finally(()=>setUploading(n=>n-1))}}/>}
  <select aria-label='send key' value={keymap.send} onChange={e=>{const k={send:e.target.value as ComposerKeymap['send']};saveKeymap(localStorage,k);setKeymap(k)}}><option value='enter'>Enter sends</option><option value='mod+enter'>⌘/Ctrl+Enter sends</option></select>
  <button type='submit' disabled={uploading>0}>Queue</button>
  {threadId&&<><button type='button' onClick={()=>void send('interrupt')}>Interrupt</button><button type='button' onClick={()=>void api(`/threads/${threadId}/stop`,{method:'POST'})}>Stop</button></>}
 </form>;
}

function RequestCards({threadId,events=[]}:{threadId:string;events?:Ev[]}){
 const[cards,setCards]=useState<Card[]>([]);const[undo,setUndo]=useState<Card|null>(null);const[val,setVal]=useState<Record<string,string>>({});
 const load=()=>api(`/threads/${threadId}/requests`).then((r:{items:Card[]})=>setCards(r.items)).catch(()=>{});
 const approvalTick=events.filter(e=>e.kind==='approval.requested'||e.kind==='approval.updated').map(e=>e.seq).join(',');
 useEffect(()=>{void load()},[threadId,approvalTick]);
 useEffect(()=>{const done=new Set(events.filter(e=>e.kind==='approval.updated'&&e.payload?.state&&e.payload.state!=='open').map(e=>String(e.payload.approvalId)));if(done.size)setCards(x=>x.filter(c=>!done.has(c.id)))},[events]);
 const act=async(c:Card,path:string,body?:unknown)=>{await api(`/approvals/${c.id}/${path}`,{method:'POST',body:body===undefined?undefined:JSON.stringify(body)});setCards(x=>x.filter(y=>y.id!==c.id));if(path==='dismiss')setUndo(c)};
 return <section aria-label='requests'>
  {cards.map(c=><article className='needs' key={c.id}><b>{c.title}</b>
   {c.inline?.kind==='env'&&<><input type='password' aria-label={c.inline.name} value={val[c.id]??''} onChange={e=>setVal(v=>({...v,[c.id]:e.target.value}))}/><button onClick={async()=>{await api('/me/environment-variables',{method:'PUT',body:JSON.stringify({variables:[{name:(c.inline as {name:string}).name,value:val[c.id]??''}]})});await act(c,'answer',{optionId:'done'})}}>Save</button></>}
   {c.inline?.kind==='desktop'&&<iframe title='desktop' src={c.inline.url}/>}
   {c.inline?.kind==='feedback'&&<><textarea aria-label='feedback report' value={val[c.id]??c.inline.body} onChange={e=>setVal(v=>({...v,[c.id]:e.target.value}))}/><button onClick={()=>void act(c,'feedback',{optionId:'send',body:val[c.id]??(c.inline as {body:string}).body})}>Send report</button><button onClick={()=>void act(c,'feedback',{optionId:'discard'})}>Discard</button></>}
   {(c.options??[]).map(o=><button key={o.id} onClick={()=>void(async()=>{const body:{optionId:string;value?:number}={optionId:o.id};if(c.kind==='budget'&&o.id==='raise'){const usd=Number(await promptDialog('Raise budget cap','USD')??'');if(!Number.isFinite(usd)||usd<=0)return;body.value=Math.round(usd*1e6)}await act(c,'answer',body)})()}>{o.label}</button>)}
   <button onClick={()=>void api(`/captains/${threadId}/approvals/dismiss`,{method:'POST'}).then(load)}>Dismiss all</button>
   <button onClick={()=>void act(c,'later',{minutes:60})}>Later</button><button onClick={()=>void act(c,'dismiss')}>Dismiss</button>
  </article>)}
  {undo&&<p>Dismissed <button onClick={async()=>{await api(`/approvals/${undo.id}/undo`,{method:'POST'});setUndo(null);await load()}}>Undo</button></p>}
 </section>;
}

function ErrorRetry({threadId,events}:{threadId:string;events:Ev[]}){const[model,setModel]=useState('');const last=[...events].reverse().find(e=>e.kind==='run.ended'&&e.payload?.error);if(!last)return null;const retry=()=>api(`/threads/${threadId}/retry`,{method:'POST',body:JSON.stringify({...(model?{adapter:'fake',model:'fake-small',connectionId:'free'}:{})})});return<article className='needs' aria-label='provider error'><b>Provider error</b><p>{String(last.payload.error.message??last.payload.error)}</p><select aria-label='retry model' value={model} onChange={e=>setModel(e.target.value)}><option value=''>same model</option><option value='fake-small'>Cursor free</option></select><button onClick={()=>void retry()}>Retry</button></article>}

export function ThreadComposer({threadId,events:raw,deviceRun=false,presence}:{threadId:string;events:Ev[];deviceRun?:boolean;presence?:{seed:string;title:string;state:FaceState}|null}){const events=Array.isArray(raw)?raw:[];
 const[draft,setDraft]=useState('');const[tick,setTick]=useState(0);const[returned,setReturned]=useState<string[]>([]);const[passage,setPassage]=useState('');const bump=()=>setTick(t=>t+1);const restored=useRef(false);const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const items=fold(events);const versions=versionGroups(events);const humans=events.filter(e=>e.kind==='user.message').sort((a,b)=>a.seq-b.seq);
 useEffect(()=>{if(restored.current||!events.length)return;restored.current=true;void api(`/threads/${threadId}/reading-place`).then((p:{seq:number|null;offset:number})=>{if(p.seq!==null)document.getElementById(`ev-${p.seq}`)?.scrollIntoView({block:'start'})}).catch(()=>{})},[threadId,events.length]);
 useEffect(()=>{const save=()=>{clearTimeout(timer.current);timer.current=setTimeout(()=>{const el=[...document.querySelectorAll<HTMLElement>('[data-seq]')].find(x=>x.getBoundingClientRect().bottom>0);if(el)void api(`/threads/${threadId}/reading-place`,{method:'PUT',body:JSON.stringify({seq:Number(el.dataset.seq),offset:Math.round(-el.getBoundingClientRect().top)})}).catch(()=>{})},300)};addEventListener('scroll',save,{passive:true,capture:true});return()=>{removeEventListener('scroll',save,true);clearTimeout(timer.current)}},[threadId]);
 const reply=(s:ThreadSection)=>setDraft(d=>quote(s)+d);
 const fork=async(kind:ForkKind,selected=passage,question?:string)=>{try{const f=await api(`/threads/${threadId}/forks`,{method:'POST',body:JSON.stringify({kind,passage:selected||undefined,question})});openThreadTab(f.id);setPassage('')}catch{toast(kind==='side'?'Side chat could not be created. Nested side chats are not supported; use Fork for a fresh copy.':'Fork could not be created.','error')}};
 useEffect(()=>{const key=(e:KeyboardEvent)=>{const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]'))return;const mac=navigator.platform.toLowerCase().includes('mac');if(keyEventAction(loadShortcuts(localStorage),e.key,{ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,meta:e.metaKey},mac)==='sideChat'){e.preventDefault();void fork('side')}};addEventListener('keydown',key);return()=>removeEventListener('keydown',key)},[threadId,passage]);
 const send=async(text:string,own:Attachment[],mode:'queue'|'interrupt')=>{
  const files=[...returned.map(fileId=>({fileId,name:fileId})),...own];
  const slash=forkSlash(text);
  if(slash&&threadId){await fork(slash.kind,'',slash.question);return}
  const btw=/^\/btw\s+([\s\S]+)$/.exec(text);
  if(btw&&threadId){const s=await api(`/threads/${threadId}/subagents`,{method:'POST',body:JSON.stringify({title:btw[1].slice(0,80),prompt:btw[1],placement:'fresh',engine:{adapter:'fake'}})});await api(`/subagents/${s.id}/start`,{method:'POST'});location.hash=`#/threads/${s.id}`;return}
  const fb=/^\/feedback\s+(.+)\n?([\s\S]*)$/.exec(text);
  if(fb){await api(`/threads/${threadId}/feedback`,{method:'POST',body:JSON.stringify({title:fb[1].trim(),body:fb[2].trim()||fb[1].trim()})});location.reload();return}
  if(files.length){await api(`/threads/${threadId}/inbox`,{method:'POST',body:JSON.stringify({text,mode,attachments:files.map(f=>f.fileId)})});setReturned([]);bump();return}
  if(deviceRun){await api(`/threads/${threadId}/device-run/reply`,{method:'POST',body:JSON.stringify({text})});return}
  if(mode==='interrupt')await api(`/threads/${threadId}/interrupt`,{method:'POST'});
  await api(`/threads/${threadId}/message`,{method:'POST',body:JSON.stringify({text})});
 };
 return <>
  <nav className='ticks' aria-label='ticks'>{humans.map((e,i)=><button key={e.seq} aria-label={`Jump to ask ${i+1}`} onClick={()=>document.getElementById(`ev-${e.seq}`)?.scrollIntoView({block:'start'})}/>)}</nav>
  <section className='events' onMouseUp={()=>{const selected=getSelection()?.toString().trim()??'';setPassage(selected.length>2?selected.slice(0,8000):'')}}>{items.map(x=>x.kind==='work'?<details key={`w${x.seq}`} data-seq={x.seq}><summary>{x.label}</summary>{x.events.map(e=><small key={e.seq} title={e.kind}>{describeEvent(e)}</small>)}</details>
   :(x.event.kind==='agent.message'||x.event.kind==='agent.delta')?<article key={x.event.seq} id={`ev-${x.event.seq}`} data-seq={x.event.seq}>{sections(x.event.seq,text(x.event)).map(s=><section key={s.index}>{s.heading&&<h3>{s.heading}</h3>}<p>{s.text}</p><InlineVisuals markdown={s.text}/><button onClick={()=>reply(s)}>Reply</button></section>)}</article>
   :versions.hidden.has(x.event.seq)?null
   :<article key={x.event.seq} id={`ev-${x.event.seq}`} data-seq={x.event.seq}><small>{x.event.kind}</small>{versions.shown.has(x.event.seq)?<SentMessage threadId={threadId} versions={versions.shown.get(x.event.seq)!} onEdited={bump}/>:<p>{text(x.event)}</p>}</article>)}</section>
  <PassageForkActions passage={passage} onFork={(kind,text)=>void fork(kind,text)}/>
  <RequestCards threadId={threadId} events={events}/>
  <ErrorRetry threadId={threadId} events={events}/>
  <QueuePanel threadId={threadId} tick={tick+events.length} onReturn={(t,a)=>{setDraft(d=>d?`${d}\n${t}`:t);setReturned(r=>[...r,...a])}}/>
  {returned.length>0&&<small aria-label='returned files'>{returned.length} attached file{returned.length>1?'s':''} kept from the returned message <button type='button' onClick={()=>setReturned([])}>Remove</button></small>}
  {runActive(events)&&<div className='presence-strip' role='status'>
   {presence&&<CaptainFace seed={presence.seed} title={presence.title} state={presence.state} size={22}/>}
   <span className='presence-action'>{currentAction(events)??'Working'}</span>
   <small>{stepCount(events)} step{stepCount(events)===1?'':'s'}</small>
  </div>}
  <ContextMeter threadId={threadId} tick={events.filter(e=>e.kind==='run.ended').length}/>
  <Composer threadId={threadId} value={draft} setValue={setDraft} onSend={send} onUploaded={bump}/>
 </>;
}

function Compose(){
 const[projects,setProjects]=useState<{id:string;name:string}[]>([]);const[projectId,setProject]=useState('');const[draft,setDraft]=useState(()=>deepLinkPrompt(location.hash,location.search));
 useEffect(()=>{api('/projects').then(setProjects).catch(()=>{})},[]);
 const create=async(text:string)=>{const t=await api('/threads',{method:'POST',body:JSON.stringify({projectId:projectId||null,title:text.split('\n')[0].slice(0,80),prompt:text,engine:'fake'})});location.hash=`#/threads/${t.id}`};
 return <main><h1>New thread</h1><select aria-label='project' value={projectId} onChange={e=>setProject(e.target.value)}><option value=''>No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><Composer value={draft} setValue={setDraft} onSend={create} attach={false}/></main>;
}
export default {path:'/compose',element:<Compose/>,nav:'Compose'}
