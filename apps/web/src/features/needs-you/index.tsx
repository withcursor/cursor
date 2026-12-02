import {toast} from '../../ui-feedback.js';
import React,{useEffect,useMemo,useState} from 'react';
import {api,money} from '../../lib/api.js';
import {keyEventAction,loadShortcuts} from '../keyboard-shortcuts/model.js';
import {Monogram} from '../../fleet.js';

export type ApprovalCard={id:string;threadId:string;question:string;kind:string;blocking?:boolean;options?:{id:string;label:string}[];detail?:Record<string,any>|null;snoozedUntil?:string|null};
export const isFeedback=(a:ApprovalCard)=>Boolean(a.detail?.feedback);

const safeKeys=['expiresAt','expiry','expires','scope','permissions','writeAccess','secretAccess','costCeiling','capUsd','amountUsd','branches','paths','repository','machine','network','budget','cap','remainingUsd'];
function safeDetail(detail:Record<string,any>|null|undefined){
 if(!detail)return[] as [string,string][];
 return safeKeys.flatMap(k=>{
  const v=detail[k];if(v==null)return[];
  if(typeof v==='object')return[[k,Array.isArray(v)?v.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(', '):JSON.stringify(v)]];
  return[[k,String(v)]];
 });
}
const title=(a:ApprovalCard)=>a.question.length>88?`${a.question.slice(0,88)}…`:a.question;

function NeedRow({a,selected,onSelect}:{a:ApprovalCard;selected:boolean;onSelect:()=>void}){
 return <button type='button' className={`need-row${selected?' selected':''}`} onClick={onSelect} aria-current={selected?'true':undefined}>
  <span className='need-kind'>{a.kind}</span>
  <span className='need-title'>{title(a)}</span>
  <span className='need-meta'>{isFeedback(a)?'thread reply':a.blocking?'blocking':'open'}</span>
 </button>;
}

function Detail({a,answer}:{a:ApprovalCard|undefined;answer:(a:ApprovalCard,optionId:string,value?:number)=>Promise<void>}){
 const[raise,setRaise]=useState('');useEffect(()=>setRaise(''),[a?.id]);
 if(!a)return <aside className='need-detail'><div className='empty-detail'>Select an item.</div></aside>;
 const facts=safeDetail(a.detail);const options=a.options?.length?a.options:[{id:'approve',label:'Approve'},{id:'stop',label:'Stop thread'}];
 const act=(id:string)=>{
  if(a.kind==='budget'&&id==='raise'){
   const usd=Number(raise);if(!Number.isFinite(usd)||usd<=0)return;
   return answer(a,id,Math.round(usd*1e6));
  }
  return answer(a,id);
 };
 return <aside className='need-detail' aria-label='approval detail'>
  <header><Monogram name={a.kind}/><div><h2>{a.question}</h2><small>{a.kind} · thread {a.threadId}</small></div></header>
  <section><h3>Bounded scope</h3>{facts.length?<dl>{facts.map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>:<p>No additional bounded scope was supplied by the backend. Secret values are never shown here.</p>}</section>
  {a.kind==='budget'&&<section><h3>Raise cap</h3><label>new cap in USD <input aria-label='raise cap usd' inputMode='decimal' value={raise} onChange={e=>setRaise(e.target.value)}/></label>{a.detail?.capUsd!=null&&<small>current cap {money(Number(a.detail.capUsd))}</small>}</section>}
  {isFeedback(a)?<div className='need-actions'><a className='button primary' href={`#/threads/${a.threadId}`}>Open thread to send or discard</a></div>:<div className='need-actions'>{options.map(o=><button key={o.id} className={o.id==='approve'?'primary':o.id==='stop'?'needs-action':undefined} disabled={a.kind==='budget'&&o.id==='raise'&&!Number(raise)} onClick={()=>void act(o.id)}>{o.label}</button>)}<a className='button' href={`#/threads/${a.threadId}`}>Open thread</a></div>}
 </aside>;
}

function Needs(){
 const[rows,setRows]=useState<ApprovalCard[]>([]);const[selected,setSelected]=useState<string|null>(null);
 useEffect(()=>{api('/approvals?state=open').then((x:ApprovalCard[])=>{setRows(x);setSelected(s=>s&&x.some(a=>a.id===s)?s:x[0]?.id??null)}).catch(()=>{})},[]);
 const index=useMemo(()=>Math.max(0,rows.findIndex(a=>a.id===selected)),[rows,selected]);
 const answer=async(a:ApprovalCard,optionId:string,value?:number)=>{
  try{await api(`/approvals/${a.id}/answer`,{method:'POST',body:JSON.stringify({optionId,value})});setRows(x=>{const next=x.filter(y=>y.id!==a.id);setSelected(next[Math.min(index,next.length-1)]?.id??null);return next})}catch{toast('Could not answer approval; shared budgets require an admin','error')}
 };
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const target=e.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]'))return;
   const action=keyEventAction(loadShortcuts(localStorage),e.key,{ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,meta:e.metaKey},navigator.platform.toLowerCase().includes('mac'));
   if(action==='inboxDown'||action==='inboxUp'){e.preventDefault();const next=action==='inboxDown'?Math.min(rows.length-1,index+1):Math.max(0,index-1);setSelected(rows[next]?.id??null)}
   if(action==='inboxOpen'&&rows[index]){e.preventDefault();location.hash=`#/threads/${rows[index].threadId}`}
  };
  addEventListener('keydown',key);return()=>removeEventListener('keydown',key);
 },[rows,index]);
 const current=rows.find(a=>a.id===selected)??rows[0];
 return <main className='needs-page'>
  <div className='needs-inbox'>
   <div className='page-head compact'><div><h1>Needs you</h1><p className='muted'>{rows.length} open · <kbd>j</kbd> <kbd>k</kbd> move · <kbd>Enter</kbd> opens thread</p></div></div>
   {rows.length===0?<div className='empty'><p>Nothing needs you. Open requests, expiring credentials, and budget decisions land here.</p><a className='button' href='#/threads'>Back to workspace</a></div>:<div className='need-list' role='listbox' aria-label='open requests' aria-activedescendant={current?`need-${current.id}`:undefined}>{rows.map(a=><div id={`need-${a.id}`} role='option' aria-selected={a.id===current?.id} key={a.id}><NeedRow a={a} selected={a.id===current?.id} onSelect={()=>setSelected(a.id)}/></div>)}</div>}
  </div>
  <Detail a={current} answer={answer}/>
 </main>;
}
export default {path:'/needs-you',element:<Needs/>,nav:'Needs you'}
