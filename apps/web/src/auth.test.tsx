import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {bootstrapCsrf,fetchAuthMode,loginErrorMessage,Setup,setupHashToken} from './auth.js';

const response=(ok:boolean,body:unknown)=>{return {ok,json:async()=>body} as Response};
describe('first-run auth web',()=>{
 it('parses the setup token from the hash and renders the owner form',()=>{
  expect(setupHashToken('#/setup?token=abc%20123')).toBe('abc 123');
  expect(setupHashToken('#/setup')).toBe('');
  const html=renderToStaticMarkup(<Setup initialToken='tok'/>);
  expect(html).toContain('Set up Flotilla');
  expect(html).toContain('aria-label="setup token"');
  expect(html).toContain('value="tok"');
 });
 it('bootstraps csrf from /auth/me only when none is stored',async()=>{
  const values=new Map<string,string>();
  Object.defineProperty(globalThis,'sessionStorage',{value:{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>void values.set(k,v),removeItem:(k:string)=>void values.delete(k)},configurable:true});
  expect(await bootstrapCsrf((async()=>response(true,{csrfToken:'csrf-1'})) as typeof fetch)).toBe(true);
  expect(values.get('csrf')).toBe('csrf-1');
  expect(await bootstrapCsrf((async()=>{throw new Error('must not fetch')}) as typeof fetch)).toBe(true);
 });
 it('uses the local reopen copy only for local-mode 401s',()=>{
  expect(loginErrorMessage('401','local')).toBe('Run `./flotilla open` to sign in again');
  expect(loginErrorMessage('401','setup-token')).toBe('401');
 });
 it('reads local auth mode and defaults conservatively to setup-token',async()=>{
  expect(await fetchAuthMode((async()=>response(true,{mode:'local'})) as typeof fetch)).toBe('local');
  expect(await fetchAuthMode((async()=>response(false,null)) as typeof fetch)).toBe('setup-token');
 });
});
