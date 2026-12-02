import React,{useEffect,useMemo,useState} from 'react';
import {api} from '../../lib/api.js';
import {Monogram} from '../../fleet.js';import {confirmDialog} from '../../ui-feedback.js';

export type Connection={id:string;label:string;baseUrl:string|null;adapter?:string;provider?:string;kind?:string;status?:string;enabled?:boolean;loginCommand?:string[]|null;models?:string[];checkedAt?:string|null;hasKey?:boolean;scope?:string};
type Provider={id:string;name:string;kind:string;adapter:string|null;baseUrl:string|null;discovery?:string};
export function validBaseUrl(v:string){return/^https?:\/\/[^\s]+$/.test(v)}
export function ConnectionEditor({connection,onSave}:{connection:Connection;onSave:(baseUrl:string|null)=>void}){const[v,setV]=useState(connection.baseUrl??'');const bad=v!==''&&!validBaseUrl(v);return <div className='row'><span>{connection.label}</span><input aria-label={`base-url-${connection.id}`} value={v} onChange={e=>setV(e.target.value)}/>{bad&&<span>Base URL must start with http:// or https://</span>}<button disabled={bad} onClick={()=>onSave(v||null)}>Save base URL</button></div>}

function ConnectForm({providers,onCreated}:{providers:Provider[];onCreated:()=>void}){
 const[provider,setProvider]=useState('');const[apiKey,setApiKey]=useState('');const[baseUrl,setBaseUrl]=useState('');const[error,setError]=useState('');
 const p=providers.find(x=>x.id===provider)??providers[0];
 useEffect(()=>{if(!provider&&providers[0])setProvider(providers[0].id)},[provider,providers]);
 const create=async()=>{
  if(!p)return;setError('');
  try{await api('/connections',{method:'POST',body:JSON.stringify({provider:p.id,...(apiKey?{apiKey}:{}),...(baseUrl?{baseUrl}:{})})});setApiKey('');setBaseUrl('');onCreated()}catch(e){setError(e instanceof Error?e.message:String(e))}
 };
 if(!providers.length)return <section className='connect-panel'><h2>Connect an agent</h2><p>No installed agent providers are exposed by the server.</p></section>;
 return <section className='connect-panel'><h2>Connect an agent</h2>
  <label>agent provider<select aria-label='agent provider' value={p?.id??''} onChange={e=>setProvider(e.target.value)}>{providers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
  {p?.kind==='api-key'&&<label>API key<input aria-label='api key' type='password' autoComplete='off' value={apiKey} onChange={e=>setApiKey(e.target.value)}/><small>Stored sealed by the server; the value is never shown after saving.</small></label>}
  {p?.discovery==='openai-models'&&<label>base URL<input aria-label='provider base url' value={baseUrl} onChange={e=>setBaseUrl(e.target.value)}/></label>}
  {p?.kind==='subscription'&&<small>Uses the vendor's sign-in. Cursor stores only the resulting credential reference.</small>}
  {error&&<p role='alert'>{error}</p>}<button onClick={()=>void create()}>Add connection</button>
 </section>;
}

function Detail({c,onChange}:{c:Connection|undefined;onChange:()=>void}){
 const[error,setError]=useState('');
 if(!c)return <aside className='connection-detail'><div className='empty-detail'>Select a connection.</div></aside>;
 const act=(path:string,body?:unknown)=>void api(path,{method:body===undefined?'POST':'PATCH',body:body===undefined?undefined:JSON.stringify(body)}).then(onChange).catch(e=>setError(e instanceof Error?e.message:String(e)));
 const needs=c.status&&c.status!=='connected';
 const saveBase=(baseUrl:string|null)=>void api(`/connections/${c.id}`,{method:'PATCH',body:JSON.stringify({baseUrl})}).then(onChange).catch(e=>setError(e instanceof Error?e.message:String(e)));
 return <aside className={`connection-detail${needs?' needs-attention':''}`} aria-label='connection detail'>
  <header><Monogram name={c.adapter??c.label} large/><div><h2>{c.label}</h2><small>{c.adapter??'agent'} · {c.provider==='flotilla-free'?'built in':c.provider??'provider'}</small></div><b>{c.status??'unknown'}</b></header>
  {error&&<p role='alert'>{error}</p>}
  <section><h3>Connection</h3><dl><dt>auth method</dt><dd>{c.kind??'unknown'}</dd><dt>credential storage</dt><dd>{c.hasKey?'sealed server credential':'vendor session or none'}</dd><dt>scope</dt><dd>{c.scope??'user'}</dd><dt>last checked</dt><dd>{c.checkedAt?new Date(c.checkedAt).toLocaleString():'not checked'}</dd></dl>{c.loginCommand&&<><h3>Vendor sign-in</h3><code>{c.loginCommand.join(' ')}</code></>}</section>
  <section><h3>Model access</h3>{c.models?.length?<div className='model-access'>{c.models.map(m=><span key={m}>{m}</span>)}</div>:<p>No models exposed.</p>}</section>
  {c.id!=='free'&&<section><h3>Endpoint</h3><ConnectionEditor connection={c} onSave={saveBase}/></section>}
  <div className='connection-actions'>{c.id!=='free'&&<><button onClick={()=>act(`/connections/${c.id}/test`)}>Test connection</button><button onClick={()=>act(`/connections/${c.id}`,{enabled:c.enabled===false})}>{c.enabled===false?'Enable':'Disable'}</button><button className='needs-action' onClick={()=>void confirmDialog('Disconnect agent?',`Disconnect ${c.label}?`).then(ok=>{if(ok)return api(`/connections/${c.id}`,{method:'DELETE'}).then(onChange).catch(e=>setError(e instanceof Error?e.message:String(e)))})}>Disconnect</button></>}</div>
 </aside>;
}

function Page(){
 const[items,setItems]=useState<Connection[]>([]);const[providers,setProviders]=useState<Provider[]>([]);const[selected,setSelected]=useState<string|null>(null);
 const load=()=>{api('/connections').then(r=>{setItems(r.items);setSelected(s=>s&&r.items.some((c:Connection)=>c.id===s)?s:r.items[0]?.id??null)}).catch(()=>{});api('/models/providers').then(r=>setProviders(r.items)).catch(()=>{})};
 useEffect(()=>{void load()},[]);
 const current=useMemo(()=>items.find(c=>c.id===selected)??items[0],[items,selected]);
 return <main className='settings-agents-page'>
  <div className='agents-list-pane'>
   <div className='page-head compact'><div><h1>Connect an agent</h1><p className='muted'>Vendor sign-in, credential state, and model access.</p></div></div>
   <div className='connection-list'>{items.map(c=><button type='button' key={c.id} className={`connection-row${c.id===current?.id?' selected':''}${c.status&&c.status!=='connected'?' needs-attention':''}`} onClick={()=>setSelected(c.id)}><Monogram name={c.adapter??c.label}/><span><b>{c.label}</b><small>{c.adapter??'agent'} · {c.kind??'unknown'}</small></span><em>{c.enabled===false?'off':c.status??'unknown'}</em></button>)}</div>
   <ConnectForm providers={providers} onCreated={()=>void load()}/>
  </div>
  <Detail c={current} onChange={()=>void load()}/>
 </main>;
}
export default {path:'/connections',element:<Page/>,nav:'Agents'}
