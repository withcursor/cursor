import React,{useEffect,useRef,useState} from 'react';import {api} from '../../lib/api.js';
export type DictationInsertion={start:number;text:string;createdAt:number;accepted:boolean};
export const DICTATION_AUTO_ACCEPT_MS=10*60*1000;
export function insertDictation(value:string,caret:number,text:string,now:number):{value:string;insertion:DictationInsertion}{const start=Math.max(0,Math.min(caret,value.length));return{value:value.slice(0,start)+text+value.slice(start),insertion:{start,text,createdAt:now,accepted:false}}}
export function acceptDueDictation(i:DictationInsertion,now:number):DictationInsertion{return now-i.createdAt>=DICTATION_AUTO_ACCEPT_MS?{...i,accepted:true}:i}
export function undoDictation(value:string,i:DictationInsertion,now:number){const due=acceptDueDictation(i,now);if(due.accepted)return{value,insertion:due,undone:false};if(value.slice(i.start,i.start+i.text.length)!==i.text)return{value,insertion:due,undone:false};return{value:value.slice(0,i.start)+value.slice(i.start+i.text.length),insertion:{...due,accepted:true},undone:true}}
export class DictationSession{
 constructor(readonly transcribe:(audio:Blob)=>Promise<string>,readonly now:()=>number=Date.now){}
 async finish(audio:Blob,value:string,caret:number){const text=await this.transcribe(audio);return insertDictation(value,caret,text,this.now())}
}
export function DictationButton({insert}:{insert:(text:string)=>void}){
 const recorder=useRef<MediaRecorder|null>(null);const streamRef=useRef<MediaStream|null>(null);const[recording,setRecording]=useState(false);const[error,setError]=useState('');
 useEffect(()=>()=>{recorder.current?.stop();streamRef.current?.getTracks().forEach(t=>t.stop())},[]);
 const stop=()=>{recorder.current?.stop();setRecording(false)};
 const start=async()=>{setError('');try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});streamRef.current=stream;const chunks:Blob[]=[];const r=new MediaRecorder(stream);recorder.current=r;r.ondataavailable=e=>chunks.push(e.data);r.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());const audio=new Blob(chunks,{type:r.mimeType||'audio/webm'});const bytes=new Uint8Array(await audio.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));try{const out=await api('/dictation/transcribe',{method:'PUT',body:JSON.stringify({audioBase64:btoa(binary),mimeType:audio.type||'audio/webm'})});insert(out.text)}catch(e){setError(e instanceof Error?e.message:String(e))}};r.start();setRecording(true)}catch(e){setError(e instanceof Error?e.message:String(e))}};
 return <><button type='button' aria-label='dictate' onClick={()=>void (recording?stop():start())}>{recording?'Stop dictation':'Dictate'}</button>{error&&<small role='alert'>{error}</small>}</>;
}
