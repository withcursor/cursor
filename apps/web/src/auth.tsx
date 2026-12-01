import React,{useEffect,useState} from 'react';
import {api} from './lib/api.js';

export type AuthMode='local'|'setup-token';
export function setupHashToken(hash:string):string{
 const query=hash.slice(hash.indexOf('?')+1);
 return hash.includes('?')?new URLSearchParams(query).get('token')??'':'';
}
export async function bootstrapCsrf(fetcher:typeof fetch=fetch):Promise<boolean>{
 if(sessionStorage.getItem('csrf'))return true;
 const res=await fetcher('/api/v1/auth/me').catch(()=>null);
 if(!res?.ok)return false;
 const body=await res.json().catch(()=>null) as {csrfToken?:string}|null;
 if(!body?.csrfToken)return false;
 sessionStorage.setItem('csrf',body.csrfToken);
 return true;
}
export function loginErrorMessage(message:string,mode:AuthMode):string{
 return message==='401'&&mode==='local'?'Run `./flotilla open` to sign in again':message;
}
export async function fetchAuthMode(fetcher:typeof fetch=fetch):Promise<AuthMode>{
 const res=await fetcher('/api/v1/auth/mode').catch(()=>null);
 if(!res?.ok)return 'setup-token';
 const body=await res.json().catch(()=>null) as {mode?:AuthMode}|null;
 return body?.mode==='local'?'local':'setup-token';
}
export function Setup({initialToken}:{initialToken?:string}){
 const[email,setEmail]=useState('');const[password,setPassword]=useState('');
 const[token,setToken]=useState(initialToken??(typeof location==='undefined'?'':setupHashToken(location.hash)));
 const[error,setError]=useState('');
 return <main className='center'><form className='card' onSubmit={async e=>{e.preventDefault();setError('');
  try{
   await api('/auth/setup',{method:'POST',body:JSON.stringify({email,password,token})});
   const r=await api('/auth/login',{method:'POST',body:JSON.stringify({email,password})});
   sessionStorage.setItem('csrf',r.csrfToken);location.hash='#/threads';
  }catch(e){setError(e instanceof Error?e.message:String(e))}
 }}><h1>Set up Flotilla</h1><p className='muted'>Create the owner account for this server.</p>{error&&<p role='alert'>{error}</p>}<input aria-label='email' type='email' autoComplete='username' placeholder='Email' value={email} onChange={e=>setEmail(e.target.value)}/><input aria-label='password' type='password' autoComplete='new-password' placeholder='Password' value={password} onChange={e=>setPassword(e.target.value)}/><input aria-label='setup token' type='password' autoComplete='one-time-code' placeholder='Setup token' value={token} onChange={e=>setToken(e.target.value)}/><button>Create owner account</button></form></main>;
}
export function useAuthMode():AuthMode|null{
 const[mode,setMode]=useState<AuthMode|null>(null);
 useEffect(()=>{let live=true;void fetchAuthMode().then(x=>{if(live)setMode(x)});return()=>{live=false}},[]);
 return mode;
}
